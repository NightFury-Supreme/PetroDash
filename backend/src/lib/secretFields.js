const { isEncryptedSecret, decryptSecret } = require('./crypto');

function hasSecretValue(value) {
  if (value === null || value === undefined || value === '') return false;
  if (typeof value === 'string' && isEncryptedSecret(value)) {
    return Boolean(decryptSecret(value));
  }
  return typeof value === 'string' ? value.trim().length > 0 : Boolean(value);
}

function redactSecretFields(obj, secretFields) {
  const src = obj && typeof obj.toObject === 'function' ? obj.toObject() : (obj || {});
  const out = { ...src };
  for (const field of secretFields) {
    out[`${field}Configured`] = hasSecretValue(src[field]);
    delete out[field];
  }
  return out;
}

function mergePreservingSecrets(orig, incoming, secretFields) {
  const base = orig && typeof orig.toObject === 'function' ? orig.toObject() : { ...(orig || {}) };
  if (!incoming || typeof incoming !== 'object') return base;
  const secretSet = new Set(secretFields);
  const configuredSet = new Set(secretFields.map((f) => `${f}Configured`));
  const mergedMap = new Map(Object.entries(base));

  for (const [key, val] of Object.entries(incoming)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (configuredSet.has(key)) continue;
    if (secretSet.has(key)) {
      if (val === undefined) continue;
      if (val === null || val === '') {
        mergedMap.set(key, '');
      } else {
        mergedMap.set(key, String(val).trim());
      }
      continue;
    }
    if (val !== undefined) {
      mergedMap.set(key, val);
    }
  }
  return Object.fromEntries(mergedMap);
}

module.exports = {
  hasSecretValue,
  redactSecretFields,
  mergePreservingSecrets,
};
