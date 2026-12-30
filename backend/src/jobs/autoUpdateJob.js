'use strict';

const { acquireLock, releaseLock } = require('../lib/redis');
const updatesService = require('../modules/admin/updates/updates.service');
const { writeAudit } = require('../middleware/audit');

const INTERVAL_MS = 5 * 60 * 1000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const LOCK_TTL_MS = 4 * 60 * 1000;
const LOCK_KEY = 'job:auto-update';
let autoUpdateInterval = null;

async function runAutoUpdateTick() {
  const lockToken = await acquireLock(LOCK_KEY, LOCK_TTL_MS);
  if (!lockToken) return;

  try {
    const settings = await updatesService.getUpdateSettings();
    if (!settings.autoUpdateEnabled) return;

    const lastCheckMs = settings.lastCheckAt ? Date.parse(settings.lastCheckAt) : 0;
    if (lastCheckMs && Date.now() - lastCheckMs < CHECK_INTERVAL_MS) return;

    const worker = await updatesService.getUpdateStatus();
    if (!worker.worker?.online) return;
    if (worker.pendingRequest || worker.update?.status === 'queued' || worker.update?.status === 'running') {
      return;
    }

    let info;
    try {
      info = await updatesService.checkUpdates({ force: false });
    } catch (err) {
      process.stderr.write(`[AutoUpdate] check failed: ${err.message}\n`);
      return;
    }

    if (!info.isUpdateAvailable) {
      await updatesService.markAutoCheck({ checkedAt: new Date() });
      return;
    }

    try {
      await updatesService.applyUpdate({
        targetVersion: info.latestVersion,
        source: 'auto',
        requestedBy: 'system:auto-update',
      });
      await updatesService.markAutoCheck({
        checkedAt: new Date(),
        queuedVersion: info.latestVersion,
      });
      await writeAudit('system', 'system.updates.auto_queued', 'updates', info.latestVersion, {
        fromVersion: info.currentVersion,
        targetVersion: info.latestVersion,
      });
      process.stdout.write(
        `[AutoUpdate] Queued update v${info.currentVersion} -> v${info.latestVersion}\n`
      );
    } catch (err) {
      if (
        err.code === 'ERR_UPDATE_IN_PROGRESS' ||
        err.code === 'ERR_UPDATE_WORKER_UNAVAILABLE'
      ) {
        return;
      }
      process.stderr.write(`[AutoUpdate] queue failed: ${err.message}\n`);
      await writeAudit('system', 'system.updates.auto_queue_failed', 'updates', info.latestVersion, {
        error: err.message,
      }).catch((auditErr) => {
        process.stderr.write(`[AutoUpdate] audit write failed: ${auditErr?.message || auditErr}\n`);
      });
    }
  } catch (err) {
    process.stderr.write(`[AutoUpdate] tick failed: ${err.message}\n`);
  } finally {
    await releaseLock(LOCK_KEY, lockToken);
  }
}

let autoUpdateStartupTimer = null;

function startAutoUpdateJob() {
  if (autoUpdateInterval || autoUpdateStartupTimer) return;
  autoUpdateStartupTimer = setTimeout(() => {
    autoUpdateStartupTimer = null;
    runAutoUpdateTick();
  }, 20000);
  if (autoUpdateStartupTimer.unref) autoUpdateStartupTimer.unref();
  autoUpdateInterval = setInterval(runAutoUpdateTick, INTERVAL_MS);
  if (autoUpdateInterval.unref) autoUpdateInterval.unref();
  process.stdout.write('[Job] Started auto-update job (checks every 6 hours after the last check)\n');
}

function stopAutoUpdateJob() {
  if (autoUpdateStartupTimer) {
    clearTimeout(autoUpdateStartupTimer);
    autoUpdateStartupTimer = null;
  }
  if (autoUpdateInterval) {
    clearInterval(autoUpdateInterval);
    autoUpdateInterval = null;
  }
}

module.exports = {
  startAutoUpdateJob,
  stopAutoUpdateJob,
  runAutoUpdateTick,
};
