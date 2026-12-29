const axios = require('axios');
const { getAccessToken } = require('../../lib/paypal');
const { getRazorpayConfig, getRazorpayClient } = require('../../lib/razorpay');

const HTTP_TIMEOUT_MS = 15000;

async function fetchProviderSubscription(provider, providerSubId) {
  if (provider === 'razorpay') {
    const cfg = await getRazorpayConfig();
    const client = getRazorpayClient(cfg);
    return client.subscriptions.fetch(providerSubId);
  }
  const { token, baseUrl } = await getAccessToken();
  const { data } = await axios.get(`${baseUrl}/v1/billing/subscriptions/${encodeURIComponent(providerSubId)}`, {
    timeout: HTTP_TIMEOUT_MS,
    headers: { Authorization: `Bearer ${token}` },
  });
  return data;
}

async function fetchPayPalSubscriptionTransactions(providerSubId, startTimeIso, endTimeIso) {
  const { token, baseUrl } = await getAccessToken();
  const params = new URLSearchParams({
    start_time: startTimeIso,
    end_time: endTimeIso,
  });
  const { data } = await axios.get(
    `${baseUrl}/v1/billing/subscriptions/${encodeURIComponent(providerSubId)}/transactions?${params.toString()}`,
    { timeout: HTTP_TIMEOUT_MS, headers: { Authorization: `Bearer ${token}` } }
  );
  return Array.isArray(data?.transactions) ? data.transactions : [];
}

async function pauseProviderSubscription(provider, providerSubId) {
  if (provider === 'razorpay') {
    const cfg = await getRazorpayConfig();
    const client = getRazorpayClient(cfg);
    await client.subscriptions.pause(providerSubId, { pause_at: 'now' });
    return;
  }
  const { token, baseUrl } = await getAccessToken();
  await axios.post(
    `${baseUrl}/v1/billing/subscriptions/${encodeURIComponent(providerSubId)}/suspend`,
    { reason: 'Paused by customer or administrator' },
    { timeout: HTTP_TIMEOUT_MS, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }
  );
}

async function resumeProviderSubscription(provider, providerSubId) {
  if (provider === 'razorpay') {
    const cfg = await getRazorpayConfig();
    const client = getRazorpayClient(cfg);
    await client.subscriptions.resume(providerSubId, { resume_at: 'now' });
    return;
  }
  const { token, baseUrl } = await getAccessToken();
  await axios.post(
    `${baseUrl}/v1/billing/subscriptions/${encodeURIComponent(providerSubId)}/activate`,
    { reason: 'Resumed by customer or administrator' },
    { timeout: HTTP_TIMEOUT_MS, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }
  );
}

async function cancelProviderSubscription(provider, providerSubId, { atPeriodEnd = true } = {}) {
  if (provider === 'razorpay') {
    const cfg = await getRazorpayConfig();
    const client = getRazorpayClient(cfg);
    await client.subscriptions.cancel(providerSubId, Boolean(atPeriodEnd));
    return;
  }
  const { token, baseUrl } = await getAccessToken();
  await axios.post(
    `${baseUrl}/v1/billing/subscriptions/${encodeURIComponent(providerSubId)}/cancel`,
    { reason: 'Cancelled by customer or administrator' },
    { timeout: HTTP_TIMEOUT_MS, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }
  );
}

module.exports = {
  fetchProviderSubscription,
  fetchPayPalSubscriptionTransactions,
  pauseProviderSubscription,
  resumeProviderSubscription,
  cancelProviderSubscription,
};
