const { acquireLock, releaseLock } = require('../lib/redis');
const AppError = require('./AppError');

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
    return await fn();
  } finally {
    await releaseLock(key, lockToken);
  }
}

module.exports = { withLock };
