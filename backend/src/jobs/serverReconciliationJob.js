const { reconcileAllServersWithPanel } = require('../utils/serverReconciler');
const { acquireLock, releaseLock } = require('../lib/redis');
const { withLockRenewal } = require('../utils/lock');

const LOCK_KEY = 'job:server_reconcile';
const LOCK_TTL_MS = 110000;
const RECONCILIATION_INTERVAL_MS = 2 * 60 * 1000;

let reconciliationInterval = null;

async function runServerReconciliationJob() {
  const lockToken = await acquireLock(LOCK_KEY, LOCK_TTL_MS);
  if (!lockToken) {
    return;
  }

  try {
    await withLockRenewal(LOCK_KEY, lockToken, LOCK_TTL_MS, async () => {
      await reconcileAllServersWithPanel();
    });
  } catch (err) {
    process.stderr.write(`[ServerReconciliationJob] Execution error: ${err.message}\n`);
  } finally {
    await releaseLock(LOCK_KEY, lockToken);
  }
}

let reconciliationStartupTimer = null;

function startServerReconciliationJob() {
  if (reconciliationInterval || reconciliationStartupTimer) return;
  reconciliationStartupTimer = setTimeout(() => {
    reconciliationStartupTimer = null;
    runServerReconciliationJob();
  }, 15000);
  if (reconciliationStartupTimer.unref) reconciliationStartupTimer.unref();
  reconciliationInterval = setInterval(runServerReconciliationJob, RECONCILIATION_INTERVAL_MS);
  if (reconciliationInterval.unref) reconciliationInterval.unref();
}

function stopServerReconciliationJob() {
  if (reconciliationStartupTimer) {
    clearTimeout(reconciliationStartupTimer);
    reconciliationStartupTimer = null;
  }
  if (reconciliationInterval) {
    clearInterval(reconciliationInterval);
    reconciliationInterval = null;
  }
}

module.exports = {
  runServerReconciliationJob,
  startServerReconciliationJob,
  stopServerReconciliationJob,
};
