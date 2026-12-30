const { setCache, acquireLock, releaseLock, publishEvent } = require('../lib/redis');
const { withLockRenewal } = require('../utils/lock');
const { runBoundedTasks } = require('../lib/backgroundEmailQueue');
const { pingUrl } = require('./pingProbe');

const PING_INTERVAL_MS = 30 * 1000;
const PING_TTL_SECONDS = 120;
const PING_CONCURRENCY = 8;
const PING_LOCK_KEY = 'job:ping_worker';
const PING_LOCK_TTL_MS = 60 * 1000;

let workerInterval = null;
let isSweeping = false;

async function recordUptime(nodeId, isUp) {
  try {
    const UptimeLog = require('../models/UptimeLog');
    const date = new Date().toISOString().split('T')[0];

    await UptimeLog.updateOne(
      { nodeId, date },
      {
        $inc: {
          totalChecks: 1,
          upChecks: isUp ? 1 : 0,
          downChecks: isUp ? 0 : 1,
        },
      },
      { upsert: true }
    );
  } catch (recordErr) {
    process.stderr.write(`[pingWorker] recordUptime failed for ${nodeId}: ${recordErr?.message || recordErr}\n`);
  }
}

async function runPingSweep() {
  if (isSweeping) return false;
  isSweeping = true;
  let lockToken = null;
  try {
    lockToken = await acquireLock(PING_LOCK_KEY, PING_LOCK_TTL_MS);
    if (!lockToken) return false;

    await withLockRenewal(PING_LOCK_KEY, lockToken, PING_LOCK_TTL_MS, async () => {
      const Location = require('../models/Location');
      const locations = await Location.find({}, { _id: 1, publicId: 1, name: 1, latencyUrl: 1 }).lean();

      const tasks = [
        async () => {
          let panelUp = false;
          if (process.env.PTERO_BASE_URL) {
            const panelPing = await pingUrl(process.env.PTERO_BASE_URL, { isConfiguredPanel: true });
            panelUp = panelPing !== -1 && panelPing !== null;
            await setCache('ping:panel', { ping: panelPing, updatedAt: new Date().toISOString() }, PING_TTL_SECONDS);
          }
          await recordUptime('panel', panelUp);
        },
        ...locations.map((location) => async () => {
          const ping = await pingUrl(location.latencyUrl);
          const isUp = ping !== -1 && ping !== null;
          const locPubId = location.publicId;
          if (locPubId) {
            await setCache(`ping:${locPubId}`, { ping, updatedAt: new Date().toISOString() }, PING_TTL_SECONDS);
            await recordUptime(locPubId, isUp);
          }
        }),
      ];

      await runBoundedTasks(tasks, PING_CONCURRENCY);

      const statusService = require('../modules/status/status.service');
      const freshStatus = await statusService.refreshSystemStatus();
      await publishEvent('system:status', { type: 'STATUS_UPDATED', data: freshStatus });
    });
    return true;
  } catch (sweepErr) {
    process.stderr.write(`[pingWorker] runPingSweep failed: ${sweepErr?.message || sweepErr}\n`);
    return false;
  } finally {
    if (lockToken) await releaseLock(PING_LOCK_KEY, lockToken);
    isSweeping = false;
  }
}

function startPingWorker() {
  if (workerInterval) return;
  void runPingSweep();
  workerInterval = setInterval(() => {
    void runPingSweep();
  }, PING_INTERVAL_MS);
  if (workerInterval.unref) workerInterval.unref();
}

function stopPingWorker() {
  if (workerInterval) {
    clearInterval(workerInterval);
    workerInterval = null;
  }
}

module.exports = { startPingWorker, stopPingWorker, runPingSweep, pingUrl };
