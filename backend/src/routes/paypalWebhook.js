const express = require('express');
const axios = require('axios');
const { getSettings } = require('../lib/settings');
const { verifyWebhookSignature, getAccessToken } = require('../lib/paypal');
const Payment = require('../models/Payment');
const WebhookEvent = require('../models/WebhookEvent');
const Subscription = require('../models/Subscription');
const { writeAudit } = require('../middleware/audit');
const AppError = require('../utils/AppError');

const router = express.Router();
const PAYPAL_HTTP_TIMEOUT_MS = 15000;

function extractOrderId(eventType, resource) {
  if (eventType === 'PAYMENT.CAPTURE.COMPLETED') {
    const relatedOrderId = resource?.supplementary_data?.related_ids?.order_id;
    return typeof relatedOrderId === 'string' ? relatedOrderId.trim() : null;
  }
  const directOrderId = resource?.id || resource?.supplementary_data?.related_ids?.order_id;
  return typeof directOrderId === 'string' ? directOrderId.trim() : null;
}

async function releaseWebhookClaim(eventId) {
  try {
    await WebhookEvent.deleteOne({ provider: 'paypal', eventId });
  } catch (err) {
    process.stderr.write(`[PayPalWebhook] Failed to release event claim ${eventId}: ${err?.message || err}\n`);
  }
}

router.post('/', express.json({ type: '*/*' }), async (req, res, next) => {
  let claimedEventId = null;
  try {
    const s = await getSettings();
    const webhookId = s?.payments?.paypal?.webhookId;
    if (!webhookId) throw AppError.badRequest('Webhook not configured', 'ERR_WEBHOOK_NOT_CONFIGURED');

    const ok = await verifyWebhookSignature({
      'paypal-transmission-id': req.header('paypal-transmission-id'),
      'paypal-transmission-time': req.header('paypal-transmission-time'),
      'paypal-cert-url': req.header('paypal-cert-url'),
      'paypal-auth-algo': req.header('paypal-auth-algo'),
      'paypal-transmission-sig': req.header('paypal-transmission-sig'),
    }, req.body);
    if (!ok) {
      throw AppError.badRequest('Invalid webhook signature', 'ERR_INVALID_SIGNATURE');
    }

    const event = req.body || {};
    const eventId = String(event.id || '').trim();
    if (!eventId) throw AppError.badRequest('Missing event id', 'ERR_MISSING_EVENT_ID');

    try {
      await WebhookEvent.create({ provider: 'paypal', eventId });
      claimedEventId = eventId;
    } catch (dupErr) {
      if (dupErr?.code === 11000) {
        return res.json({ ok: true, duplicate: true });
      }
      throw dupErr;
    }

    const eventType = String(event.event_type || '').toUpperCase();
    const resource = event.resource || {};

    if (eventType.startsWith('BILLING.SUBSCRIPTION.')) {
      const paypalSubId = resource?.id || resource?.subscription_id;
      if (typeof paypalSubId !== 'string' || paypalSubId.length < 10 || paypalSubId.length > 100) {
        return res.json({ ok: true });
      }

      const sub = await Subscription.findOne({ paypalSubscriptionId: { $eq: paypalSubId } });
      if (!sub) return res.json({ ok: true });

      if (eventType === 'BILLING.SUBSCRIPTION.ACTIVATED') {
        sub.status = 'active';
        sub.currentPeriodStart = new Date(resource?.billing_info?.last_payment?.time || event.create_time || Date.now());
        sub.currentPeriodEnd = new Date(resource?.billing_info?.next_billing_time || Date.now());
        sub.cancelAtPeriodEnd = false;
      } else if (eventType === 'BILLING.SUBSCRIPTION.CANCELLED' || eventType === 'BILLING.SUBSCRIPTION.EXPIRED') {
        sub.status = 'canceled';
        sub.cancelAtPeriodEnd = false;
      } else if (eventType === 'BILLING.SUBSCRIPTION.SUSPENDED') {
        sub.status = 'paused';
      }
      await sub.save();
      return res.json({ ok: true });
    }

    if (eventType === 'CHECKOUT.ORDER.COMPLETED' || eventType === 'PAYMENT.CAPTURE.COMPLETED') {
      const orderId = extractOrderId(eventType, resource);
      if (orderId && /^[A-Za-z0-9_-]{1,64}$/.test(orderId)) {
        const payment = await Payment.findOne({ provider: 'paypal', providerOrderId: orderId });
        if (payment && payment.status === 'CREATED') {
          const { baseUrl, token } = await getAccessToken();
          let captureData = null;
          try {
            const r = await axios.get(`${baseUrl}/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
              headers: { Authorization: `Bearer ${token}` },
              timeout: PAYPAL_HTTP_TIMEOUT_MS,
            });
            captureData = r.data;
          } catch (fetchErr) {
            process.stderr.write(`[PayPalWebhook] Order fetch failed for ${orderId}: ${fetchErr?.message || fetchErr}\n`);
            await writeAudit(null, 'payment.paypal.webhook_fetch_failed', 'payment', payment.publicId || orderId, {
              orderId,
              error: fetchErr?.message || String(fetchErr),
            }).catch((auditErr) => {
              process.stderr.write(`[PayPalWebhook] Audit write failed: ${auditErr?.message || auditErr}\n`);
            });
            await releaseWebhookClaim(claimedEventId);
            claimedEventId = null;
            throw AppError.serviceUnavailable('Failed to verify PayPal order state', 'ERR_PAYPAL_GATEWAY');
          }
          if (captureData && String(captureData.status || '').toUpperCase() === 'COMPLETED') {
            const { processCapturedPayment } = require('../lib/paymentProcessor');
            const procResult = await processCapturedPayment(payment, captureData, orderId);
            if (!procResult?.success && !procResult?.alreadyProcessed) {
              throw AppError.internal('Webhook payment processing failed', 'ERR_WEBHOOK_PROCESSING_FAILED');
            }
          }
        }
      }
    }

    return res.json({ ok: true });
  } catch (e) {
    if (claimedEventId) {
      await releaseWebhookClaim(claimedEventId);
    }
    next(e instanceof AppError ? e : AppError.internal('Webhook processing failed', 'ERR_WEBHOOK_PROCESSING_FAILED'));
  }
});

module.exports = router;
