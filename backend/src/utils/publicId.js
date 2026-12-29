const crypto = require('crypto');
const { toSafeString } = require('./safeFields');

const ID_PREFIXES = {
  user: 'usr',
  server: 'srv',
  ticket: 'tkt',
  message: 'msg',
  plan: 'pln',
  location: 'loc',
  egg: 'egg',
  gift: 'gft',
  coupon: 'cpn',
  payment: 'pay',
  subscription: 'sub',
  userplan: 'upl',
  userPlan: 'upl',
  plancategory: 'pcat',
  planCategory: 'pcat',
  eggcategory: 'ecat',
  eggCategory: 'ecat',
  usersession: 'ses',
  userSession: 'ses',
  earnsession: 'esn',
  earnSession: 'esn',
  earnrewardclaim: 'erc',
  earnRewardClaim: 'erc',
  discordserver: 'dsc',
  discordServer: 'dsc',
  auditlog: 'aud',
  auditLog: 'aud',
  cointransaction: 'ctx',
  coinTransaction: 'ctx',
};

const NON_ID_HEX_KEY_RE = /token|hash|secret|digest|signature|checksum/i;

function resolvePrefix(entityTypeOrPrefix) {
  if (!entityTypeOrPrefix) return 'obj';
  const raw = String(entityTypeOrPrefix).trim();
  const lower = raw.toLowerCase();
  return ID_PREFIXES[raw] || ID_PREFIXES[lower] || lower;
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function generatePublicId(entityTypeOrPrefix) {
  const prefix = resolvePrefix(entityTypeOrPrefix);
  return `${prefix}_${crypto.randomBytes(10).toString('hex')}`;
}

function isValidPublicId(id, expectedTypeOrPrefix = null) {
  if (typeof id !== 'string') return false;
  const trimmed = id.trim();
  if (expectedTypeOrPrefix) {
    const prefix = escapeRegExp(resolvePrefix(expectedTypeOrPrefix));
    return new RegExp(`^${prefix}_[0-9a-f]{20}$`, 'i').test(trimmed);
  }
  return /^[a-z]{3,4}_[0-9a-f]{20}$/i.test(trimmed);
}

function isValidEntityId(id, expectedTypeOrPrefix = null) {
  return isValidPublicId(id, expectedTypeOrPrefix);
}

function buildIdFilter(id) {
  if (!id) return { publicId: { $eq: null } };
  if (Array.isArray(id)) {
    const ids = id.map((item) => toSafeString(item).trim()).filter(Boolean);
    return ids.length > 0 ? { publicId: { $in: ids } } : { publicId: { $eq: null } };
  }
  const clean = toSafeString(id).trim();
  return { publicId: { $eq: clean || null } };
}

function isRawObjectIdValue(val) {
  return Boolean(val && typeof val === 'object' && (val._bsontype === 'ObjectID' || val._bsontype === 'ObjectId' || val.constructor?.name === 'ObjectId'));
}

function formatPublicEntity(doc, entityTypeOrPrefix = null, seen = new WeakSet()) {
  if (!doc) return doc;
  if (Array.isArray(doc)) {
    if (seen.has(doc)) return [];
    seen.add(doc);
    return doc
      .map((item) => formatPublicEntity(item, entityTypeOrPrefix, seen))
      .filter((item) => item !== null && item !== undefined);
  }
  if (typeof doc === 'string' && /^[0-9a-fA-F]{24}$/.test(doc)) {
    return null;
  }
  if (typeof doc !== 'object') return doc;
  if (doc instanceof Date || doc instanceof RegExp || Buffer.isBuffer(doc)) return doc;
  if (isRawObjectIdValue(doc)) return null;
  if (seen.has(doc)) return null;
  seen.add(doc);

  const raw = typeof doc.toObject === 'function' ? doc.toObject() : (doc._doc ? { ...doc._doc } : { ...doc });
  const { _id, __v, publicId: _rawPubId, ...rest } = raw;
  const entityId = raw.publicId || (typeof raw.id === 'string' && isValidPublicId(raw.id) ? raw.id : null);

  const formatted = {
    ...rest,
    ...(entityId ? { id: entityId } : {}),
  };

  delete formatted._id;
  delete formatted.__v;
  delete formatted.publicId;

  for (const key of Object.keys(formatted)) {
    const val = formatted[key];
    if (typeof val === 'string' && /^[0-9a-fA-F]{24}$/.test(val) && !NON_ID_HEX_KEY_RE.test(key)) {
      delete formatted[key];
      continue;
    }
    if (val && typeof val === 'object' && !(val instanceof Date) && !(val instanceof RegExp) && !Buffer.isBuffer(val)) {
      if (isRawObjectIdValue(val)) {
        delete formatted[key];
      } else if (Array.isArray(val)) {
        formatted[key] = val
          .map((item) => (
            item && typeof item === 'object'
              ? formatPublicEntity(item, null, seen)
              : (typeof item === 'string' && /^[0-9a-fA-F]{24}$/.test(item) && !NON_ID_HEX_KEY_RE.test(key) ? null : item)
          ))
          .filter((item) => item !== null && item !== undefined);
      } else {
        formatted[key] = formatPublicEntity(val, null, seen);
      }
    }
  }

  delete formatted._id;
  delete formatted.__v;
  delete formatted.publicId;

  return formatted;
}

module.exports = {
  ID_PREFIXES,
  generatePublicId,
  isValidPublicId,
  isValidEntityId,
  buildIdFilter,
  formatPublicEntity,
};
