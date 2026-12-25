export function extractApiErrorCode(data: unknown, fallback = 'ERR_INTERNAL_SERVER'): string {
  if (!data || typeof data !== 'object') return fallback;
  const obj = data as Record<string, unknown>;
  const err = obj.error;
  if (err && typeof err === 'object') {
    const errObj = err as Record<string, unknown>;
    if (typeof errObj.code === 'string' && errObj.code) return errObj.code;
    if (typeof errObj.message === 'string' && errObj.message) return errObj.message;
  }
  if (typeof err === 'string' && err) return err;
  if (typeof obj.errorCode === 'string' && obj.errorCode) return obj.errorCode;
  if (typeof obj.code === 'string' && obj.code) return obj.code;
  if (typeof obj.message === 'string' && obj.message) return obj.message;
  return fallback;
}

const DETAIL_MESSAGE_CODES = new Set([
  'ERR_BAD_REQUEST',
  'ERR_PANEL_VALIDATION',
  'ERR_SERVER_POWER_CONFLICT',
]);

export function extractApiErrorMessage(data: unknown, fallback = 'ERR_INTERNAL_SERVER'): string {
  const code = extractApiErrorCode(data, fallback);
  if (DETAIL_MESSAGE_CODES.has(code) && data && typeof data === 'object') {
    const message = (data as Record<string, unknown>).message;
    if (typeof message === 'string' && message.trim()) {
      return message.trim();
    }
  }
  return code;
}
