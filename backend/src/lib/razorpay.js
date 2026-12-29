const crypto = require('crypto');
const Razorpay = require('razorpay');
const { getSettings } = require('./settings');
const { getCurrencyDecimals } = require('../config/currencies');
const AppError = require('../utils/AppError');

function isValidRazorpayKeyId(keyId) {
  return /^rzp_(test|live)_[A-Za-z0-9]{10,40}$/.test(String(keyId || '').trim());
}

function resolveRazorpayConfig(settings) {
  const rp = settings?.payments?.razorpay || {};
  const envKeyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
  const envKeySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
  const envWebhookSecret = String(process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const envMode = String(process.env.RAZORPAY_MODE || '').trim().toLowerCase();

  const dbKeyId = String(rp.keyId || '').trim();
  const dbKeySecret = String(rp.keySecret || '').trim();
  const dbHasCredentials = Boolean(dbKeyId || dbKeySecret);

  const keyId = dbHasCredentials ? dbKeyId : envKeyId;
  const keySecret = dbHasCredentials ? dbKeySecret : envKeySecret;
  const webhookSecret = String(rp.webhookSecret || '').trim() || envWebhookSecret;

  const sandbox = rp.sandbox !== undefined ? Boolean(rp.sandbox) : envMode === 'sandbox';
  const mode = sandbox ? 'sandbox' : 'live';
  const keyMode = keyId.startsWith('rzp_test_') ? 'sandbox' : (keyId.startsWith('rzp_live_') ? 'live' : '');
  const modeMatches = !keyMode || keyMode === mode;

  const envConfigured = isValidRazorpayKeyId(envKeyId) && Boolean(envKeySecret);
  const configured = isValidRazorpayKeyId(keyId) && Boolean(keySecret);
  const enabled = dbHasCredentials ? rp.enabled === true : (rp.enabled === true || envConfigured);

  return {
    enabled,
    sandbox,
    mode,
    keyMode,
    modeMatches,
    keyId,
    keySecret,
    webhookSecret,
    configured,
  };
}

async function getRazorpayConfig({ requireEnabled = false } = {}) {
  const settings = await getSettings();
  const cfg = resolveRazorpayConfig(settings);
  if (requireEnabled && !cfg.enabled) {
    throw AppError.badRequest('Razorpay payments are disabled', 'ERR_RAZORPAY_DISABLED');
  }
  if (!cfg.configured) {
    throw AppError.badRequest('Razorpay is not configured', 'ERR_RAZORPAY_CONFIG');
  }
  if (!cfg.modeMatches) {
    throw AppError.badRequest(
      cfg.sandbox
        ? 'Sandbox mode requires a rzp_test_ Key ID'
        : 'Live mode requires a rzp_live_ Key ID',
      'ERR_RAZORPAY_MODE_MISMATCH'
    );
  }
  return { ...cfg, settings };
}

function getRazorpayClient(cfg) {
  return new Razorpay({ key_id: cfg.keyId, key_secret: cfg.keySecret });
}

function safeEqualHex(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  if (!left || left.length !== right.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(left, 'utf8'), Buffer.from(right, 'utf8'));
  } catch {
    return false;
  }
}

function verifyPaymentSignature(orderId, paymentId, signature, keySecret) {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  const expected = crypto
    .createHmac('sha256', String(keySecret))
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return safeEqualHex(expected, signature);
}

function verifySubscriptionSignature(paymentId, subscriptionId, signature, keySecret) {
  if (!paymentId || !subscriptionId || !signature || !keySecret) return false;
  const expected = crypto
    .createHmac('sha256', String(keySecret))
    .update(`${paymentId}|${subscriptionId}`)
    .digest('hex');
  return safeEqualHex(expected, signature);
}

function verifyWebhookSignature(rawBody, signature, webhookSecret) {
  if (!rawBody || !signature || !webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', String(webhookSecret))
    .update(Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody)))
    .digest('hex');
  return safeEqualHex(expected, signature);
}

function buildRazorpayCaptureData(payment, payEntity, referenceId) {
  const currency = String(payment.currency || 'USD').toUpperCase();
  const unitAmount = Number(payment.amount);
  const data = {
    id: String(payEntity.order_id || payment.providerOrderId),
    purchase_units: [
      {
        reference_id: String(referenceId || ''),
        payments: {
          captures: [
            {
              id: String(payEntity.id),
              status: 'COMPLETED',
              amount: { value: unitAmount, currency_code: currency },
            },
          ],
        },
      },
    ],
  };
  Object.defineProperty(data, '_razorpayEntity', { value: payEntity, enumerable: false });
  return data;
}

function describeRazorpayError(err) {
  if (!err) return 'Unknown Razorpay error';
  if (typeof err === 'string') return err;
  const parts = [];
  const status = err.statusCode || err.status;
  if (status) parts.push(`status=${status}`);
  const nested = err.error;
  if (typeof nested === 'string' && nested) {
    parts.push(nested);
  } else if (nested && typeof nested === 'object') {
    if (nested.description) parts.push(String(nested.description));
    else if (nested.code) parts.push(String(nested.code));
  }
  if (typeof err.message === 'string' && err.message) parts.push(err.message);
  if (typeof err.code === 'string' && err.code) parts.push(err.code);
  if (!parts.length) {
    try {
      return JSON.stringify(err);
    } catch {
      return 'Unserializable Razorpay error';
    }
  }
  return parts.join(' | ');
}

function extractRazorpaySettlement(payEntity) {
  const baseCurr = String(payEntity?.base_currency || '').trim().toUpperCase();
  const baseAmtRaw = Number(payEntity?.base_amount);
  if (!/^[A-Z]{3}$/.test(baseCurr) || !Number.isFinite(baseAmtRaw) || baseAmtRaw <= 0) return null;
  const decimals = getCurrencyDecimals(baseCurr);
  return {
    settlementAmount: Number((baseAmtRaw / (10 ** decimals)).toFixed(decimals)),
    settlementCurrency: baseCurr,
  };
}

module.exports = {
  isValidRazorpayKeyId,
  resolveRazorpayConfig,
  getRazorpayConfig,
  getRazorpayClient,
  verifyPaymentSignature,
  verifySubscriptionSignature,
  verifyWebhookSignature,
  buildRazorpayCaptureData,
  extractRazorpaySettlement,
  describeRazorpayError,
};
