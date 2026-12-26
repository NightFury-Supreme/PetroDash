const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const { withLock } = require('../utils/lock');
const { buildIdFilter } = require('../utils/publicId');

async function resolveCanonicalEntity(Model, rawId) {
  if (!rawId) return null;
  const rawStr = typeof rawId === 'string' ? rawId.trim() : String(rawId);
  if (!rawStr) return null;
  const filter = mongoose.Types.ObjectId.isValid(rawStr) && /^[0-9a-fA-F]{24}$/.test(rawStr)
    ? { _id: rawStr }
    : buildIdFilter(rawStr);
  return Model.findOne(filter).select({ _id: 1, publicId: 1 }).lean();
}

async function withEntityLock(Model, rawId, scope, ttlMs, fn, options = {}) {
  const doc = await resolveCanonicalEntity(Model, rawId);
  if (!doc || !doc.publicId) {
    if (options.allowMissing) {
      return fn(null);
    }
    throw new AppError(
      options.notFoundMessage || 'Resource not found',
      404,
      options.notFoundCode || 'ERR_NOT_FOUND'
    );
  }
  const lockKey = `${scope}:${doc.publicId}`;
  return withLock(
    lockKey,
    ttlMs,
    () => fn(doc),
    options.errorMessage,
    options.errorCode,
    options.statusCode
  );
}

module.exports = {
  resolveCanonicalEntity,
  withEntityLock,
};
