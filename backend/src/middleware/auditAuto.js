const { writeAudit, sanitizeMeta, stripQueryString } = require('./audit');

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const EXCLUDED_AUTO_AUDIT_PATHS = new Set([
  '/api/servers/stream/ticket',
  '/api/oauth/exchange',
  '/api/paypal/webhook',
  '/api/razorpay/webhook',
]);
const REDACTED_PREVIEW_PREFIXES = ['/api/auth', '/api/oauth', '/api/admin/settings', '/api/admin/earn', '/api/paypal', '/api/razorpay', '/api/subscriptions', '/api/admin/subscriptions'];

function shouldRedactPreview(cleanPath) {
  return REDACTED_PREVIEW_PREFIXES.some((prefix) => cleanPath.startsWith(prefix));
}

function auditAuto() {
  return (req, res, next) => {
    if (!MUTATING_METHODS.has(req.method)) return next();
    const started = Date.now();
    const rawPath = req.originalUrl || req.url || '';
    const cleanPath = stripQueryString(rawPath).replace(/\/+$/, '');
    if (EXCLUDED_AUTO_AUDIT_PATHS.has(cleanPath)) return next();
    const method = req.method;
    const bodySnapshot = sanitizeMeta(req.body);
    const redactPreview = shouldRedactPreview(cleanPath);
    const chunks = [];
    if (!redactPreview) {
      const origJson = res.json.bind(res);
      res.json = function wrapJson(data) {
        try {
          chunks.push(JSON.stringify(data));
        } catch (jsonErr) {
          process.stderr.write(`[AuditAuto] response serialization failed: ${jsonErr.message}\n`);
        }
        return origJson(data);
      };
    }

    res.on('finish', () => {
      if (req._auditLogged) return;
      const status = res.statusCode;
      const relPath = cleanPath.replace(/^\/api\/?/, '');
      const pathSegments = relPath.split('/').filter(Boolean);
      const actionSegments = pathSegments.filter((seg) => !/^[a-z]{3,4}_[0-9a-f]{20}$/i.test(seg));
      const smartAction = actionSegments.join('.') || `api.${method.toLowerCase()}`;
      const resourceType = actionSegments[0] || 'system';
      const resourceId = req.params?.id || req.params?.serverId || req.params?.userId || undefined;
      const responsePreview = redactPreview ? '[redacted]' : chunks.join('').slice(0, 500);
      let severity = 'INFO';
      if (status >= 400 && status < 500) severity = 'WARNING';
      if (status >= 500) severity = 'ERROR';

      writeAudit(req, smartAction, resourceType, resourceId, {
        path: cleanPath,
        status,
        durationMs: Date.now() - started,
        success: status >= 200 && status < 400,
        body: bodySnapshot,
        method,
        responsePreview,
        severity,
        requestId: req.requestId,
      }).catch((auditErr) => {
        process.stderr.write(`[AuditAuto] writeAudit failed: ${auditErr.message}\n`);
      });
    });

    next();
  };
}

module.exports = { auditAuto };
