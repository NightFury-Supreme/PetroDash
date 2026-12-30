const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pipeline, Transform } = require('stream');
const { promisify } = require('util');
const AuditLog = require('../models/AuditLog');
const { acquireLock, releaseLock } = require('../lib/redis');
const { withLockRenewal } = require('../utils/lock');

const pipelineAsync = promisify(pipeline);
const LOCK_KEY = 'job:prune_audit_logs';
const LOCK_TTL_MS = 10 * 60 * 1000;

async function pruneAuditLogs() {
  const lockToken = await acquireLock(LOCK_KEY, LOCK_TTL_MS);
  if (!lockToken) return;

  try {
    await withLockRenewal(LOCK_KEY, lockToken, LOCK_TTL_MS, async () => {
      const daysToKeep = 90;
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

      const count = await AuditLog.countDocuments({ createdAt: { $lt: cutoffDate } });
      if (count === 0) return;

      const backupDir = path.join(__dirname, '../../backups/logs');
      await fs.promises.mkdir(backupDir, { recursive: true, mode: 0o700 });

      const stamp = `${cutoffDate.toISOString().split('T')[0]}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const backupFileName = `audit_logs_${stamp}.jsonl.gz`;
      const backupFilePath = path.join(backupDir, backupFileName);

      process.stdout.write(`[Job] Starting backup of ${count} audit logs to ${backupFileName}...\n`);

      const cursor = AuditLog.find({ createdAt: { $lt: cutoffDate } }).lean().cursor();
      const gzip = zlib.createGzip();
      const outStream = fs.createWriteStream(backupFilePath, { mode: 0o600 });
      const jsonlStringify = new Transform({
        objectMode: true,
        transform(doc, _encoding, callback) {
          callback(null, `${JSON.stringify(doc)}\n`);
        },
      });

      await pipelineAsync(cursor, jsonlStringify, gzip, outStream);

      const result = await AuditLog.deleteMany({ createdAt: { $lt: cutoffDate } });
      if (result.deletedCount > 0) {
        process.stdout.write(`[Job] Pruned ${result.deletedCount} old audit logs (older than ${daysToKeep} days)\n`);
      }
    });
  } catch (err) {
    process.stderr.write(`[Job] pruneAuditLogs error: ${err.message}\n`);
  } finally {
    await releaseLock(LOCK_KEY, lockToken);
  }
}

let pruneStartupTimer = null;
let pruneInterval = null;

function startPruneLogsJob() {
  if (pruneInterval || pruneStartupTimer) return;
  pruneStartupTimer = setTimeout(() => {
    pruneStartupTimer = null;
    pruneAuditLogs();
  }, 30000);
  if (pruneStartupTimer.unref) pruneStartupTimer.unref();
  pruneInterval = setInterval(pruneAuditLogs, 24 * 60 * 60 * 1000);
  if (pruneInterval.unref) pruneInterval.unref();
  process.stdout.write('[Job] Started audit logs pruning job\n');
}

function stopPruneLogsJob() {
  if (pruneStartupTimer) {
    clearTimeout(pruneStartupTimer);
    pruneStartupTimer = null;
  }
  if (pruneInterval) {
    clearInterval(pruneInterval);
    pruneInterval = null;
  }
}

module.exports = {
  pruneAuditLogs,
  startPruneLogsJob,
  stopPruneLogsJob,
};
