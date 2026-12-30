const { acquireLock, renewLock, releaseLock } = require('../lib/redis');
const AppError = require('./AppError');

async function withLockRenewal(key, token, ttlMs, fn) {
  const intervalMs = Math.max(1000, Math.floor(ttlMs / 3));
  let renewing = false;
  let stopped = false;
  const timer = ttlMs >= 3000
    ? setInterval(() => {
      if (stopped || renewing) return;
      renewing = true;
      renewLock(key, token, ttlMs)
        .then((ok) => {
          if (!stopped && !ok) {
            process.stderr.write(`[Lock] Failed to renew lock ${key}\n`);
          }
        })
        .catch((err) => {
          if (!stopped) {
            process.stderr.write(`[Lock] Renewal error for ${key}: ${err?.message || err}\n`);
          }
        })
        .finally(() => {
          renewing = false;
        });
    }, intervalMs)
    : null;
  if (timer && typeof timer.unref === 'function') timer.unref();

  try {
    return await fn();
  } finally {
    stopped = true;
    if (timer) clearInterval(timer);
  }
}

async function withLock(
  key,
  ttlMs,
  fn,
  errorMessage = 'Operation in progress, please retry',
  errorCode = 'ERR_CONCURRENT_TRANSACTION',
  statusCode = 409
) {
  const lockToken = await acquireLock(key, ttlMs);
  if (!lockToken) {
    throw new AppError(errorMessage, statusCode, errorCode);
  }
  try {
    return await withLockRenewal(key, lockToken, ttlMs, fn);
  } finally {
    await releaseLock(key, lockToken);
  }
}

module.exports = { withLock, withLockRenewal };
