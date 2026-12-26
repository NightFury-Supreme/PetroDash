const Server = require('../models/Server');
const Payment = require('../models/Payment');
const User = require('../models/User');
const { isValidEntityId, buildIdFilter } = require('./publicId');

const VALID_ID_CHARS = /^[a-zA-Z0-9_-]+$/;

function scanMentionTokens(text, tagPrefix) {
  const tokens = [];
  const marker = `[@${tagPrefix}:`;
  let cursor = 0;

  while (cursor < text.length) {
    const start = text.indexOf(marker, cursor);
    if (start === -1) break;

    const idStart = start + marker.length;
    const sep = text.indexOf(':', idStart);
    if (sep === -1) break;

    const close = text.indexOf(']', sep + 1);
    if (close === -1) break;

    const id = text.slice(idStart, sep);
    const label = text.slice(sep + 1, close);

    if (id.length > 0 && id.length <= 64 && VALID_ID_CHARS.test(id) && label.length > 0 && !label.includes('[')) {
      tokens.push({ start, end: close + 1, id, label });
      cursor = close + 1;
    } else {
      const nextMarker = text.indexOf(marker, idStart);
      cursor = nextMarker !== -1 && nextMarker < close + 1 ? nextMarker : close + 1;
    }
  }

  return tokens;
}

function replaceInvalidTokens(text, tokens, validIds, invalidLabel) {
  if (tokens.length === 0) return text;
  let result = '';
  let lastIndex = 0;

  for (const token of tokens) {
    result += text.slice(lastIndex, token.start);
    if (validIds.has(token.id)) {
      result += text.slice(token.start, token.end);
    } else {
      result += `[${invalidLabel}: ${token.label}]`;
    }
    lastIndex = token.end;
  }

  result += text.slice(lastIndex);
  return result;
}

async function sanitizeTicketMentions(body, userId) {
  if (!body || typeof body !== 'string') return body;

  let sanitizedBody = body;
  const serverTokens = scanMentionTokens(sanitizedBody, 'server');
  const invoiceTokens = scanMentionTokens(sanitizedBody, 'invoice');

  if (serverTokens.length === 0 && invoiceTokens.length === 0) {
    return sanitizedBody;
  }

  const userDoc = await User.findOne(buildIdFilter(userId)).select('_id').lean();
  const ownerObjectId = userDoc ? userDoc._id : null;

  if (serverTokens.length > 0) {
    const candidateServerIds = [...new Set(serverTokens.map((t) => t.id).filter((id) => isValidEntityId(id, 'server')))];
    const validServers = ownerObjectId && candidateServerIds.length > 0
      ? await Server.find({
          publicId: { $in: candidateServerIds },
          owner: ownerObjectId,
        }).select('publicId').lean()
      : [];
    const validServerIds = new Set(validServers.map((s) => s.publicId).filter(Boolean));
    sanitizedBody = replaceInvalidTokens(sanitizedBody, serverTokens, validServerIds, 'Invalid Server');
  }

  const updatedInvoiceTokens = scanMentionTokens(sanitizedBody, 'invoice');
  if (updatedInvoiceTokens.length > 0) {
    const candidateInvoiceIds = [...new Set(updatedInvoiceTokens.map((t) => t.id).filter((id) => isValidEntityId(id, 'payment')))];
    const validInvoices = ownerObjectId && candidateInvoiceIds.length > 0
      ? await Payment.find({
          publicId: { $in: candidateInvoiceIds },
          userId: ownerObjectId,
        }).select('publicId').lean()
      : [];
    const validInvoiceIds = new Set(validInvoices.map((p) => p.publicId).filter(Boolean));
    sanitizedBody = replaceInvalidTokens(sanitizedBody, updatedInvoiceTokens, validInvoiceIds, 'Invalid Invoice');
  }

  return sanitizedBody;
}

module.exports = {
  sanitizeTicketMentions,
};
