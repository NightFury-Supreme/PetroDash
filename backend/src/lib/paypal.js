const axios = require('axios');
const { getSettings } = require('./settings');
const AppError = require('../utils/AppError');

const PAYPAL_TIMEOUT_MS = 10000;
const ALLOWED_CERT_HOSTS = new Set(['api.paypal.com', 'api.sandbox.paypal.com', 'api-m.paypal.com', 'api-m.sandbox.paypal.com']);

function isValidPayPalCertUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ''));
    return parsed.protocol === 'https:' && ALLOWED_CERT_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

async function getAccessToken({ requireEnabled = false } = {}) {
  const s = await getSettings();
  const paypal = s?.payments?.paypal || {};
  if (requireEnabled && !paypal.enabled) {
    throw AppError.badRequest('PayPal payments are disabled', 'ERR_PAYPAL_DISABLED');
  }
  if (!paypal.clientId || !paypal.clientSecret) {
    throw AppError.badRequest('PayPal is not configured', 'ERR_PAYPAL_CONFIG');
  }
  const isSandbox = paypal.sandbox !== undefined
    ? Boolean(paypal.sandbox)
    : String(process.env.PAYPAL_MODE || '').toLowerCase() === 'sandbox';
  const baseUrl = isSandbox ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
  let res;
  try {
    res = await axios.post(
      `${baseUrl}/v1/oauth2/token`,
      new URLSearchParams({ grant_type: 'client_credentials' }).toString(),
      {
        timeout: PAYPAL_TIMEOUT_MS,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        auth: { username: paypal.clientId, password: paypal.clientSecret },
      }
    );
  } catch (authErr) {
    process.stderr.write(`[PayPal] OAuth token request failed: ${authErr.message}\n`);
    throw AppError.badRequest('Failed to authenticate with PayPal', 'ERR_PAYPAL_CONFIG');
  }
  return { token: res.data.access_token, baseUrl, paypal, settings: s };
}

async function verifyWebhookSignature(headers, eventBody) {
  const transmissionId = headers['paypal-transmission-id'];
  const transmissionTime = headers['paypal-transmission-time'];
  const certUrl = headers['paypal-cert-url'];
  const authAlgo = headers['paypal-auth-algo'];
  const transmissionSig = headers['paypal-transmission-sig'];

  if (!transmissionId || !transmissionTime || !certUrl || !authAlgo || !transmissionSig) {
    throw AppError.badRequest('Missing required PayPal webhook signature headers', 'ERR_INVALID_WEBHOOK_HEADERS');
  }
  if (!isValidPayPalCertUrl(certUrl)) {
    throw AppError.badRequest('Invalid PayPal certificate URL', 'ERR_INVALID_WEBHOOK_HEADERS');
  }

  const s = await getSettings();
  const webhookId = s?.payments?.paypal?.webhookId;
  if (!webhookId) throw AppError.badRequest('Webhook not configured', 'ERR_WEBHOOK_NOT_CONFIGURED');

  const { token, baseUrl } = await getAccessToken();
  const verifyRes = await axios.post(
    `${baseUrl}/v1/notifications/verify-webhook-signature`,
    {
      auth_algo: authAlgo,
      cert_url: certUrl,
      transmission_id: transmissionId,
      transmission_sig: transmissionSig,
      transmission_time: transmissionTime,
      webhook_id: webhookId,
      webhook_event: eventBody,
    },
    {
      timeout: PAYPAL_TIMEOUT_MS,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    }
  );
  return (verifyRes.data?.verification_status || '').toUpperCase() === 'SUCCESS';
}

module.exports = { getAccessToken, verifyWebhookSignature, isValidPayPalCertUrl };
