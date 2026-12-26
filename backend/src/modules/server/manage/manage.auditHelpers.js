const path = require('path');

const MAX_AUDIT_LIST_ITEMS = 50;
const MAX_AUDIT_TEXT_LENGTH = 256;
const SENSITIVE_VAR_PATTERN = /(PASSWORD|PASSWD|PASS|SECRET|TOKEN|API_?KEY|PRIVATE_?KEY|CREDENTIAL|AUTH)/i;
const SENSITIVE_CMD_PATTERN = /^(\/?(?:login|register|changepassword|passwd|authme\s+\S+|token|secret|apikey)\b)/i;
const SENSITIVE_FLAG_PATTERN = /(--?(?:password|passwd|pass|token|secret|api[-_]?key|auth)=?)(\s+|=)\S+/gi;

function truncateAuditText(value, max = MAX_AUDIT_TEXT_LENGTH) {
  const str = String(value ?? '');
  return str.length > max ? `${str.slice(0, max)}...` : str;
}

function joinAuditPath(root, rel) {
  const cleanRoot = `/${String(root || '/').trim().replace(/\\/g, '/').replace(/^\/+/, '')}`;
  const cleanRel = String(rel || '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleanRel) return path.posix.normalize(cleanRoot);
  return path.posix.resolve(cleanRoot, cleanRel);
}

function formatAuditFileList(root, names, limit = MAX_AUDIT_LIST_ITEMS) {
  const list = Array.isArray(names) ? names : [];
  const sliced = list.slice(0, limit).map((name) => joinAuditPath(root, name));
  if (list.length > limit) {
    sliced.push(`(+${list.length - limit} more)`);
  }
  return sliced;
}

function describeRenameOrMove(root, files) {
  const entries = (Array.isArray(files) ? files : []).map((entry) => {
    const fromPath = joinAuditPath(root, entry.from);
    const toPath = joinAuditPath(root, entry.to);
    const isMove = path.posix.dirname(fromPath) !== path.posix.dirname(toPath);
    return { from: entry.from, to: entry.to, fromPath, toPath, isMove };
  });

  if (entries.length === 1) {
    const single = entries[0];
    if (single.isMove) {
      return {
        action: 'file.move',
        details: {
          root,
          changes: { path: { old: single.fromPath, new: single.toPath } },
        },
      };
    }
    return {
      action: 'file.rename',
      details: {
        root,
        changes: { file: { old: single.fromPath, new: single.toPath } },
      },
    };
  }

  const moved = entries.filter((item) => item.isMove).map((item) => `${item.fromPath} -> ${item.toPath}`);
  const renamed = entries.filter((item) => !item.isMove).map((item) => `${item.fromPath} -> ${item.toPath}`);
  const action = moved.length > 0 && renamed.length === 0 ? 'file.move' : 'file.rename';

  return {
    action,
    details: {
      root,
      count: entries.length,
      ...(moved.length > 0 ? { moved } : {}),
      ...(renamed.length > 0 ? { renamed } : {}),
    },
  };
}

function sanitizePullUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    parsed.username = '';
    parsed.password = '';
    const hasQuery = Boolean(parsed.search);
    parsed.search = '';
    parsed.hash = '';
    return hasQuery ? `${parsed.toString()}?[redacted]` : parsed.toString();
  } catch {
    return '[invalid-url]';
  }
}

function formatCommandAudit(rawCommand) {
  const trimmed = String(rawCommand || '').trim();
  if (!trimmed) return '';
  if (SENSITIVE_CMD_PATTERN.test(trimmed)) {
    const firstWord = trimmed.split(/\s+/)[0];
    return `${firstWord} [redacted]`;
  }
  const masked = trimmed.replace(SENSITIVE_FLAG_PATTERN, '$1$2[redacted]');
  return truncateAuditText(masked);
}

function redactStartupVariable(key, value) {
  if (SENSITIVE_VAR_PATTERN.test(String(key || ''))) {
    return '[redacted]';
  }
  return truncateAuditText(value);
}

function formatCronExpression(payload) {
  return [
    payload?.minute || '*',
    payload?.hour || '*',
    payload?.dayOfMonth || '*',
    payload?.month || '*',
    payload?.dayOfWeek || '*',
  ].join(' ');
}

function formatAllocationAddress(allocation) {
  if (!allocation || !allocation.port) return null;
  if (allocation.ip) return `${allocation.ip}:${allocation.port}`;
  return String(allocation.port);
}

module.exports = {
  joinAuditPath,
  formatAuditFileList,
  describeRenameOrMove,
  sanitizePullUrl,
  formatCommandAudit,
  redactStartupVariable,
  formatCronExpression,
  formatAllocationAddress,
};
