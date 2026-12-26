function errorHandler(err, req, res, _next) {
  let status = 500;
  let code = 'ERR_INTERNAL_SERVER';
  let message = 'Internal server error';
  let details = null;

  if (err && err.isOperational) {
    status = typeof err.statusCode === 'number' ? err.statusCode : 500;
    code = typeof err.code === 'string' && err.code ? err.code : 'ERR_BAD_REQUEST';
    message = typeof err.message === 'string' && err.message ? err.message : 'An error occurred';
    if (
      err.details &&
      typeof err.details === 'object' &&
      !err.details.stack &&
      !err.details.isAxiosError &&
      !err.details.config
    ) {
      details = err.details;
    }
  } else if (err && err.name === 'ZodError' && Array.isArray(err.issues)) {
    status = 400;
    const firstMsg = typeof err.issues[0]?.message === 'string' ? err.issues[0].message : '';
    code = firstMsg.startsWith('ERR_') ? firstMsg : 'ERR_VALIDATION_FAILED';
    message = firstMsg || 'Validation failed';
    details = typeof err.flatten === 'function' ? err.flatten() : err.issues;
  } else if (err && err.type === 'entity.parse.failed') {
    status = 400;
    code = 'ERR_INVALID_JSON';
    message = 'Malformed JSON in request body';
  } else if (err && err.code === 'LIMIT_FILE_SIZE') {
    status = 400;
    code = 'ERR_FILE_TOO_LARGE';
    message = 'File exceeds maximum upload size';
  } else if (err) {
    const reqId = req?.requestId || 'unknown';
    process.stderr.write(`[ErrorHandler] requestId=${reqId} ${err.stack || err.message || err}\n`);
  }

  res.status(status).json({
    error: code,
    message,
    details,
  });
}

module.exports = errorHandler;
