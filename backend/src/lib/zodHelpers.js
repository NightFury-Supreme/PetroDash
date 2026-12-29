const { z } = require('zod');

const strictBoolean = z.boolean();

const queryBoolean = z.preprocess((val) => {
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true') return true;
    if (lower === 'false') return false;
  }
  return val;
}, z.boolean());

function isSafeUrlOrRelative(val) {
  const s = String(val || '').trim();
  if (!s) return false;
  if (s.startsWith('/') && !s.startsWith('//')) return true;
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const safeUrlOrRelativeSchema = z.string().max(500).refine(
  (val) => {
    const s = String(val || '').trim();
    if (!s) return true;
    return isSafeUrlOrRelative(s);
  },
  { message: 'URL must be http, https, or relative path' }
);

module.exports = {
  strictBoolean,
  queryBoolean,
  isSafeUrlOrRelative,
  safeUrlOrRelativeSchema,
};
