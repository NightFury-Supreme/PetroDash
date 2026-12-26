const crypto = require('crypto');

function generateSecureCode(length = 6) {
  const min = 10 ** (length - 1);
  const max = (10 ** length) - 1;
  return String(crypto.randomInt(min, max + 1));
}

function constantTimeCompare(a, b) {
  const aBuf = Buffer.from(String(a));
  const bBuf = Buffer.from(String(b));
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function hashString(input) {
  return crypto.createHash('sha256').update(String(input)).digest('hex');
}

function validatePasswordStrength(password) {
  const errors = [];
  if (typeof password !== 'string' || password.length < 12) {
    errors.push('Password must be at least 12 characters long');
    return { isValid: false, errors };
  }
  if (!/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  }
  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  }
  if (!/\d/.test(password)) {
    errors.push('Password must contain at least one number');
  }
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) {
    errors.push('Password must contain at least one special character');
  }
  const commonPatterns = [/123456/, /password/i, /qwerty/i, /abc123/i, /admin/i, /letmein/i];
  for (const pattern of commonPatterns) {
    if (pattern.test(password)) {
      errors.push('Password contains common patterns and is not secure');
      break;
    }
  }
  return { isValid: errors.length === 0, errors };
}

function hasServerLimitsChanged(current, updated) {
  const limitKeys = ['diskMb', 'memoryMb', 'cpuPercent', 'backups', 'databases', 'allocations'];
  return limitKeys.some((key) => Number(current?.[key] || 0) !== Number(updated?.[key] || 0));
}

module.exports = {
  generateSecureCode,
  constantTimeCompare,
  hashString,
  validatePasswordStrength,
  hasServerLimitsChanged,
};
