const Subscription = require('../../models/Subscription');
const { getRazorpayClient, extractRazorpaySettlement, describeRazorpayError } = require('../../lib/razorpay');
const { getCurrencyDecimals, roundCurrencyAmount } = require('../../config/currencies');
const AppError = require('../../utils/AppError');
const {
  PAYPAL_SUB_ID_REGEX,
  RAZORPAY_SUB_ID_REGEX,
  RAZORPAY_PAY_ID_REGEX,
  normalizePayPalStatus,
  normalizeRazorpayStatus,
} = require('./subscriptions.constants');
const { fetchProviderSubscription } = require('./subscriptions.remote');
const { fulfillSubscriptionCharge, applySubscriptionStatusEvent } = require('./subscriptions.fulfill');

async function handlePayPalSubscriptionWebhook(event) {
  const eventType = String(event?.event_type || '').toUpperCase();
  const resource = event?.resource || {};

  if (eventType === 'PAYMENT.SALE.COMPLETED') {
    const paypalSubId = String(resource?.billing_agreement_id || '').trim();
    const saleId = String(resource?.id || '').trim();
    if (!PAYPAL_SUB_ID_REGEX.test(paypalSubId) || !saleId) return { handled: false };

    const sub = await Subscription.findOne({ provider: 'paypal', providerSubscriptionId: paypalSubId });
    if (!sub) return { handled: false };

    const amountVal = Number(resource?.amount?.total ?? resource?.amount?.value);
    const currency = String(resource?.amount?.currency || resource?.amount?.currency_code || sub.currency).toUpperCase();
    let remote = null;
    try {
      remote = await fetchProviderSubscription('paypal', paypalSubId);
    } catch (err) {
      process.stderr.write(`[PayPalWebhook] Failed to fetch subscription ${paypalSubId}: ${err?.message || err}\n`);
    }
    const feeVal = Number(resource?.transaction_fee?.value);
    const feeCurr = String(resource?.transaction_fee?.currency || currency).toUpperCase();
    const captureData = {
      id: paypalSubId,
      status: 'COMPLETED',
      purchase_units: [
        {
          amount: { value: amountVal, currency_code: currency },
          payments: {
            captures: [
              {
                id: saleId,
                status: 'COMPLETED',
                create_time: resource?.create_time || event?.create_time,
                amount: { value: amountVal, currency_code: currency },
                seller_receivable_breakdown: {
                  ...(Number.isFinite(feeVal) ? { paypal_fee: { value: feeVal, currency_code: feeCurr } } : {}),
                  ...(Number.isFinite(feeVal) && Number.isFinite(amountVal)
                    ? { net_amount: { value: roundCurrencyAmount(amountVal - feeVal, currency), currency_code: currency } }
                    : {}),
                },
              },
            ],
          },
        },
      ],
    };

    await fulfillSubscriptionCharge({
      subscriptionId: sub._id,
      provider: 'paypal',
      chargeId: saleId,
      amount: amountVal,
      currency,
      periodStart: resource?.create_time ? new Date(resource.create_time) : new Date(),
      periodEnd: remote?.billing_info?.next_billing_time ? new Date(remote.billing_info.next_billing_time) : null,
      rawCaptureData: captureData,
    });
    return { handled: true };
  }

  if (eventType === 'PAYMENT.SALE.DENIED' || eventType === 'BILLING.SUBSCRIPTION.PAYMENT.FAILED') {
    const paypalSubId = String(resource?.billing_agreement_id || resource?.id || '').trim();
    if (!PAYPAL_SUB_ID_REGEX.test(paypalSubId)) return { handled: false };
    await applySubscriptionStatusEvent({
      provider: 'paypal',
      providerSubscriptionId: paypalSubId,
      status: 'past_due',
      eventType,
    });
    return { handled: true };
  }

  if (eventType.startsWith('BILLING.SUBSCRIPTION.')) {
    const paypalSubId = String(resource?.id || resource?.subscription_id || '').trim();
    if (!PAYPAL_SUB_ID_REGEX.test(paypalSubId)) return { handled: false };

    let nextStatus = null;
    let cancelAtPeriodEnd;
    if (eventType === 'BILLING.SUBSCRIPTION.ACTIVATED' || eventType === 'BILLING.SUBSCRIPTION.RE-ACTIVATED') {
      nextStatus = 'active';
      cancelAtPeriodEnd = false;
    } else if (eventType === 'BILLING.SUBSCRIPTION.SUSPENDED') {
      nextStatus = 'paused';
    } else if (eventType === 'BILLING.SUBSCRIPTION.CANCELLED') {
      nextStatus = 'canceled';
      cancelAtPeriodEnd = false;
    } else if (eventType === 'BILLING.SUBSCRIPTION.EXPIRED') {
      nextStatus = 'expired';
      cancelAtPeriodEnd = false;
    } else {
      nextStatus = normalizePayPalStatus(resource?.status);
    }

    await applySubscriptionStatusEvent({
      provider: 'paypal',
      providerSubscriptionId: paypalSubId,
      status: nextStatus,
      periodStart: resource?.billing_info?.last_payment?.time ? new Date(resource.billing_info.last_payment.time) : null,
      periodEnd: resource?.billing_info?.next_billing_time ? new Date(resource.billing_info.next_billing_time) : null,
      cancelAtPeriodEnd,
      eventType,
    });
    return { handled: true };
  }

  return { handled: false };
}

async function handleRazorpaySubscriptionWebhook(event, cfg) {
  const eventType = String(event?.event || '').toLowerCase();
  if (!eventType.startsWith('subscription.')) return { handled: false };

  const subEntity = event?.payload?.subscription?.entity || {};
  const payEntityRaw = event?.payload?.payment?.entity || {};
  const rzpSubId = String(subEntity.id || '').trim();
  if (!RAZORPAY_SUB_ID_REGEX.test(rzpSubId)) return { handled: false };

  const sub = await Subscription.findOne({ provider: 'razorpay', providerSubscriptionId: rzpSubId });
  if (!sub) return { handled: false };

  if (eventType === 'subscription.charged') {
    const payId = String(payEntityRaw.id || '').trim();
    if (!RAZORPAY_PAY_ID_REGEX.test(payId)) return { handled: false };
    const client = getRazorpayClient(cfg);
    let payEntity;
    try {
      payEntity = await client.payments.fetch(payId);
    } catch (fetchErr) {
      process.stderr.write(`[RazorpayWebhook] Fetch subscription payment failed for ${payId}: ${describeRazorpayError(fetchErr)}\n`);
      throw AppError.serviceUnavailable('Failed to verify Razorpay subscription payment', 'ERR_RAZORPAY_GATEWAY');
    }
    if (!payEntity || String(payEntity.status || '').toLowerCase() !== 'captured') return { handled: true };

    const currency = String(payEntity.currency || sub.currency).toUpperCase();
    const decimals = getCurrencyDecimals(currency);
    const majorAmount = Number((Number(payEntity.amount || 0) / (10 ** decimals)).toFixed(decimals));
    const settlement = extractRazorpaySettlement(payEntity);
    const captureData = {
      id: rzpSubId,
      purchase_units: [{ payments: { captures: [{ id: payId, status: 'COMPLETED', amount: { value: majorAmount, currency_code: currency } }] } }],
    };
    Object.defineProperty(captureData, '_razorpayEntity', { value: payEntity, enumerable: false });

    await fulfillSubscriptionCharge({
      subscriptionId: sub._id,
      provider: 'razorpay',
      chargeId: payId,
      amount: majorAmount,
      currency,
      periodStart: subEntity.current_start ? new Date(Number(subEntity.current_start) * 1000) : new Date(),
      periodEnd: subEntity.current_end ? new Date(Number(subEntity.current_end) * 1000) : null,
      rawCaptureData: captureData,
      settlementAmount: settlement?.settlementAmount ?? null,
      settlementCurrency: settlement?.settlementCurrency ?? null,
    });
    return { handled: true };
  }

  let nextStatus = normalizeRazorpayStatus(subEntity.status);
  let cancelAtPeriodEnd;
  if (eventType === 'subscription.paused') nextStatus = 'paused';
  else if (eventType === 'subscription.resumed' || eventType === 'subscription.activated') {
    nextStatus = 'active';
    cancelAtPeriodEnd = false;
  } else if (eventType === 'subscription.pending' || eventType === 'subscription.halted') nextStatus = 'past_due';
  else if (eventType === 'subscription.cancelled') {
    nextStatus = 'canceled';
    cancelAtPeriodEnd = false;
  } else if (eventType === 'subscription.completed') {
    nextStatus = 'expired';
    cancelAtPeriodEnd = false;
  }

  await applySubscriptionStatusEvent({
    provider: 'razorpay',
    providerSubscriptionId: rzpSubId,
    status: nextStatus,
    periodStart: subEntity.current_start ? new Date(Number(subEntity.current_start) * 1000) : null,
    periodEnd: subEntity.current_end ? new Date(Number(subEntity.current_end) * 1000) : null,
    cancelAtPeriodEnd,
    eventType,
  });
  return { handled: true };
}

module.exports = {
  handlePayPalSubscriptionWebhook,
  handleRazorpaySubscriptionWebhook,
};
