const AuditLog = require('../models/AuditLog');

const MAX_QUEUE_SIZE = 5000;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ringBuffer = new Array(MAX_QUEUE_SIZE);
let ringHead = 0;
let ringTail = 0;
let ringSize = 0;
let isFlushing = false;
const sanitizedObjects = new WeakSet();

const SENSITIVE_SUBSTRINGS = [
  'authorization',
  'password',
  'passwd',
  'secret',
  'token',
  'apikey',
  'api_key',
  'backupcode',
  'verificationcode',
  'resetcode',
  'smtppass',
  'cookie',
  'jwt',
  'totp',
  'twofactor',
  'tfa',
  'privatekey',
  'creditcard',
  'cvv',
  'passphrase',
  'signature',
];

const EXACT_SENSITIVE_KEYS = new Set(['auth', 'key', 'pass']);

function isSensitiveKey(key) {
  const lower = String(key || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (!lower) return false;
  if (EXACT_SENSITIVE_KEYS.has(lower)) return true;
  return SENSITIVE_SUBSTRINGS.some((sub) => lower.includes(sub));
}

function sanitizeAuditValue(value, seen) {
  if (value === null || value === undefined) return value;
  const valType = typeof value;
  if (valType === 'string') {
    return value.length > 5000 ? `${value.substring(0, 5000)}... [TRUNCATED]` : value;
  }
  if (valType === 'number' || valType === 'boolean') return value;
  if (valType === 'bigint') return value.toString();
  if (valType !== 'object') return undefined;
  if (sanitizedObjects.has(value)) return value;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (Buffer.isBuffer(value)) return '[buffer]';
  if (seen.has(value)) return undefined;
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      const out = new Array(value.length);
      for (let i = 0; i < value.length; i += 1) {
        const cleaned = sanitizeAuditValue(value[i], seen);
        out[i] = cleaned === undefined ? null : cleaned;
      }
      return out;
    }
    if (typeof value.toJSON === 'function' && value.constructor !== Object) {
      return sanitizeAuditValue(value.toJSON(), seen);
    }
    const entries = [];
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      if (UNSAFE_KEYS.has(k)) continue;
      if (isSensitiveKey(k)) {
        entries.push([k, '[redacted]']);
        continue;
      }
      const cleaned = sanitizeAuditValue(value[k], seen);
      if (cleaned !== undefined) entries.push([k, cleaned]);
    }
    return Object.fromEntries(entries);
  } finally {
    seen.delete(value);
  }
}

function sanitizeMeta(meta) {
  try {
    if (!meta || typeof meta !== 'object') return meta;
    if (sanitizedObjects.has(meta)) return meta;
    const cleaned = sanitizeAuditValue(meta, new WeakSet());
    if (cleaned && typeof cleaned === 'object') {
      sanitizedObjects.add(cleaned);
    }
    return cleaned;
  } catch (sanitizeErr) {
    process.stderr.write(`[Audit] sanitizeMeta failed: ${sanitizeErr.message}\n`);
    return {};
  }
}

function enqueueEntry(entry) {
  if (ringSize === MAX_QUEUE_SIZE) {
    ringBuffer[ringHead] = undefined;
    ringHead = (ringHead + 1) % MAX_QUEUE_SIZE;
    ringSize -= 1;
    process.stderr.write('[Audit] queue full; dropped oldest entry\n');
  }
  ringBuffer[ringTail] = entry;
  ringTail = (ringTail + 1) % MAX_QUEUE_SIZE;
  ringSize += 1;
}

function drainQueue() {
  if (ringSize === 0) return [];
  const batch = new Array(ringSize);
  for (let i = 0; i < batch.length; i += 1) {
    batch[i] = ringBuffer[ringHead];
    ringBuffer[ringHead] = undefined;
    ringHead = (ringHead + 1) % MAX_QUEUE_SIZE;
  }
  ringSize = 0;
  return batch;
}

async function flushQueue() {
  if (isFlushing || ringSize === 0) return;
  isFlushing = true;
  const batch = drainQueue();
  try {
    await AuditLog.insertMany(batch, { ordered: false });
  } catch (flushErr) {
    process.stderr.write(`[Audit] insertMany failed (${batch.length} entries): ${flushErr.message}\n`);
  } finally {
    isFlushing = false;
  }
}

const flushInterval = setInterval(() => {
  flushQueue().catch((err) => {
    process.stderr.write(`[Audit] scheduled flush error: ${err.message}\n`);
  });
}, 5000);
if (flushInterval.unref) flushInterval.unref();

function stopAuditFlush() {
  clearInterval(flushInterval);
}

module.exports = {
  sanitizeMeta,
  enqueueEntry,
  drainQueue,
  flushQueue,
  stopAuditFlush,
  getQueueStats: () => ({ size: ringSize, head: ringHead, tail: ringTail, maxSize: MAX_QUEUE_SIZE }),
};
