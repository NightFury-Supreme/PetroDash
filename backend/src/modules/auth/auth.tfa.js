const crypto = require('crypto');
const { verifySync } = require('otplib');
const User = require('../../models/User');
const { hashString, constantTimeCompare } = require('../../utils/security');
const { decryptSecret } = require('../../lib/crypto');

const TOTP_STEP_SECONDS = 30;
const TOTP_WINDOW_TOLERANCE = 1;

function hashBackupCode(code) {
  return `sha256:${hashString(String(code || '').trim().toLowerCase())}`;
}

function getCurrentTotpStep(nowMs = Date.now()) {
  return Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
}

function findMatchingTotpStep(secret, token) {
  const clean = String(token || '').trim();
  if (!/^\d{6}$/.test(clean) || !secret) return null;
  const nowMs = Date.now();
  try {
    const res = verifySync({ token: clean, secret });
    if (!res || res.valid !== true) return null;
  } catch {
    return null;
  }
  const baseStep = getCurrentTotpStep(nowMs);
  for (let delta = -TOTP_WINDOW_TOLERANCE; delta <= TOTP_WINDOW_TOLERANCE; delta += 1) {
    const step = baseStep + delta;
    try {
      const check = verifySync({ token: clean, secret, epoch: step * TOTP_STEP_SECONDS });
      if (check && check.valid === true) return step;
    } catch {
      continue;
    }
  }
  return baseStep;
}

async function consumeTotpAtomically(user, token) {
  let secret;
  try {
    secret = decryptSecret(user.tfaSecret);
  } catch (err) {
    process.stderr.write(`[2FA] Failed to decrypt tfaSecret: ${err?.message || err}\n`);
    return false;
  }
  const step = findMatchingTotpStep(secret, token);
  if (step === null) return false;
  const updated = await User.findOneAndUpdate(
    {
      _id: user._id,
      $or: [
        { tfaLastUsedStep: null },
        { tfaLastUsedStep: { $exists: false } },
        { tfaLastUsedStep: { $lt: step } },
      ],
    },
    { $set: { tfaLastUsedStep: step } },
    { returnDocument: 'after' }
  ).select('_id');
  return Boolean(updated);
}

async function consumeBackupCodeAtomically(user, code) {
  const clean = String(code || '').trim().toLowerCase();
  if (!/^[a-f0-9]{8}$/.test(clean)) return false;
  const list = Array.isArray(user.tfaBackupCodes) ? user.tfaBackupCodes : [];
  if (list.length === 0) return false;

  const hashedCandidate = hashBackupCode(clean);
  const matchedEntry = list.find((stored) => {
    const s = String(stored || '');
    if (s.startsWith('sha256:')) {
      return constantTimeCompare(s, hashedCandidate);
    }
    return constantTimeCompare(s.toLowerCase(), clean);
  });
  if (!matchedEntry) return false;

  const updated = await User.findOneAndUpdate(
    { _id: user._id, tfaBackupCodes: matchedEntry },
    { $pull: { tfaBackupCodes: matchedEntry } },
    { returnDocument: 'after' }
  ).select('_id');
  return Boolean(updated);
}

function generateHashedBackupCodes(count = 8) {
  const plain = Array.from({ length: count }, () => crypto.randomBytes(4).toString('hex'));
  const hashed = plain.map((code) => hashBackupCode(code));
  return { plain, hashed };
}

module.exports = {
  hashBackupCode,
  consumeTotpAtomically,
  consumeBackupCodeAtomically,
  generateHashedBackupCodes,
};
