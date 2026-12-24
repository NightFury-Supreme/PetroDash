const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSafeKey(key) {
  return (
    typeof key === 'string' &&
    key.length > 0 &&
    !FORBIDDEN_KEYS.has(key) &&
    !key.startsWith('$') &&
    !key.includes('.')
  );
}

function toSafeString(value) {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function escapeRegex(value) {
  return toSafeString(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pickAllowedFields(source, allowedKeys) {
  if (!source || typeof source !== 'object') return {};
  const entries = [];
  for (const key of allowedKeys) {
    if (isSafeKey(key) && Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      entries.push([key, source[key]]);
    }
  }
  return Object.fromEntries(entries);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date);
}

function collectDiffs(diffMap, sourceObj, origObj, newObj, prefix, allowedSet) {
  if (!isPlainObject(sourceObj)) return;
  for (const key of Object.keys(sourceObj)) {
    if (!isSafeKey(key)) continue;
    if (allowedSet && !prefix && !allowedSet.has(key)) continue;
    const srcVal = sourceObj[key];
    if (srcVal === undefined) continue;
    const origVal = origObj && isSafeKey(key) ? origObj[key] : undefined;
    const newVal = newObj && isSafeKey(key) ? newObj[key] : undefined;
    const fieldName = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(srcVal)) {
      collectDiffs(
        diffMap,
        srcVal,
        isPlainObject(origVal) ? origVal : {},
        isPlainObject(newVal) ? newVal : {},
        fieldName,
        null
      );
    } else if (JSON.stringify(origVal) !== JSON.stringify(newVal)) {
      diffMap.set(fieldName, { old: origVal, new: newVal });
    }
  }
}

function computeFieldDiffs(sourceObj, originalObj, updatedObj, allowedKeys = null) {
  const diffMap = new Map();
  const allowedSet = Array.isArray(allowedKeys) ? new Set(allowedKeys) : null;
  collectDiffs(diffMap, sourceObj, originalObj, updatedObj, '', allowedSet);
  return Object.fromEntries(diffMap);
}

function maskSensitiveDiffs(changes, sensitiveSubstrings = ['token', 'secret']) {
  if (!changes || typeof changes !== 'object') return {};
  const needles = sensitiveSubstrings.map((s) => String(s).toLowerCase());
  const out = {};
  for (const [key, diff] of Object.entries(changes)) {
    const lower = key.toLowerCase();
    const isSensitive = needles.some((n) => lower.includes(n));
    if (isSensitive && diff && typeof diff === 'object') {
      out[key] = {
        old: diff.old ? '******' : diff.old,
        new: diff.new ? '******' : diff.new,
      };
    } else {
      out[key] = diff;
    }
  }
  return out;
}

module.exports = {
  isSafeKey,
  toSafeString,
  escapeRegex,
  pickAllowedFields,
  computeFieldDiffs,
  maskSensitiveDiffs,
};
