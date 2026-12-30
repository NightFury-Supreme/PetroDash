const express = require('express');
const crypto = require('crypto');
const { getRazorpayConfig, getRazorpayClient, verifyWebhookSignature, buildRazorpayCaptureData, extractRazorpaySettlement, describeRazorpayError } = require('../lib/razorpay');
const { withLock } = require('../utils/lock');
const Payment = require('../models/Payment');
const WebhookEvent = require('../models/WebhookEvent');
const { handleRazorpaySubscriptionWebhook } = require('../modules/subscriptions/subscriptions.webhooks');
const AppError = require('../utils/AppError');
const { toRazorpaySubunits } = require('../config/currencies');

const router = express.Router();
const ORDER_ID_REGEX = /^order_[A-Za-z0-9]{1,40}$/;
const PAYMENT_ID_REGEX = /^pay_[A-Za-z0-9]{1,40}$/;

async function releaseWebhookClaim(eventId) {
  try {
    await WebhookEvent.deleteOne({ provider: 'razorpay', eventId });
  } catch (err) {
    process.stderr.write(`[RazorpayWebhook] Failed to release event claim ${eventId}: ${err?.message || err}\n`);
  }
}

router.post('/', async (req, res, next) => {
  let claimedEventId = null;
  try {
    const cfg = await getRazorpayConfig();
    if (!cfg.webhookSecret) {
      throw AppError.badRequest('Webhook not configured', 'ERR_WEBHOOK_NOT_CONFIGURED');
    }

    const signature = String(req.header('x-razorpay-signature') || '');
    const rawBody = req.rawBody;
    if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
      throw AppError.badRequest('Missing raw webhook body', 'ERR_INVALID_SIGNATURE');
    }
    const ok = verifyWebhookSignature(rawBody, signature, cfg.webhookSecret);
    if (!ok) {
      throw AppError.badRequest('Invalid webhook signature', 'ERR_INVALID_SIGNATURE');
    }

    const event = req.body || {};
    const eventId = String(req.header('x-razorpay-event-id') || '').trim()
      || crypto.createHash('sha256').update(rawBody).digest('hex').slice(0, 40);

    try {
      await WebhookEvent.create({ provider: 'razorpay', eventId });
      claimedEventId = eventId;
    } catch (dupErr) {
      if (dupErr?.code === 11000) {
        return res.json({ ok: true, duplicate: true });
      }
      throw dupErr;
    }

    const eventType = String(event.event || '');
    if (eventType.startsWith('subscription.')) {
      await handleRazorpaySubscriptionWebhook(event, cfg);
      return res.json({ ok: true });
    }
    const entity = event?.payload?.payment?.entity || {};

    if (eventType === 'payment.failed') {
      const orderId = String(entity.order_id || '').trim();
      if (orderId && ORDER_ID_REGEX.test(orderId)) {
        const failedPayment = await Payment.findOneAndUpdate(
          { provider: 'razorpay', providerOrderId: orderId, status: 'CREATED' },
          { $set: { status: 'FAILED' } },
          { returnDocument: 'after' }
        ).populate('userId', 'username email').populate('planId', 'name').lean();
        if (failedPayment?.userId?.email) {
          const { safeSendEmail, buildActionUrl, formatCurrencyDisplay } = require('../lib/emailNotifications');
          await safeSendEmail('paymentFailed', failedPayment.userId.email, {
            username: failedPayment.userId.username || 'User',
            itemName: failedPayment.itemType === 'credit_topup' ? 'Credit Top-Up' : (failedPayment.planId?.name || 'Plan Purchase'),
            amount: await formatCurrencyDisplay(failedPayment.amount, failedPayment.currency),
            paymentMethod: 'Razorpay',
            orderId,
            reason: String(entity.error_description || entity.error_reason || 'Payment declined').slice(0, 160),
            actionUrl: buildActionUrl('/shop'),
          });
        }
      }
      return res.json({ ok: true });
    }

    if (eventType === 'payment.captured') {
      const orderId = String(entity.order_id || '').trim();
      const paymentId = String(entity.id || '').trim();
      if (!ORDER_ID_REGEX.test(orderId) || !PAYMENT_ID_REGEX.test(paymentId)) return res.json({ ok: true });

      await withLock(`razorpay:order:${orderId}`, 15000, async () => {
        const payment = await Payment.findOne({ provider: 'razorpay', providerOrderId: orderId });
        if (!payment || !['CREATED', 'PENDING', 'FAILED'].includes(payment.status)) return;

        const currency = String(payment.currency || 'USD').toUpperCase();
        const expectedSubunits = toRazorpaySubunits(payment.amount, currency);
        const client = getRazorpayClient(cfg);

        let payEntity;
        try {
          payEntity = await client.payments.fetch(paymentId);
        } catch (fetchErr) {
          process.stderr.write(`[RazorpayWebhook] Fetch payment failed for ${paymentId}: ${describeRazorpayError(fetchErr)}\n`);
          throw AppError.serviceUnavailable('Failed to verify Razorpay payment state', 'ERR_RAZORPAY_GATEWAY');
        }
        if (!payEntity || String(payEntity.order_id || '') !== orderId) return;
        if (String(payEntity.currency || '').toUpperCase() !== currency) return;
        if (Number(payEntity.amount) !== Number(expectedSubunits)) return;
        if (String(payEntity.status || '').toLowerCase() !== 'captured') return;

        const settlement = extractRazorpaySettlement(payEntity);
        const promoted = await Payment.findOneAndUpdate(
          { _id: payment._id, status: { $in: ['CREATED', 'PENDING', 'FAILED'] } },
          {
            $set: {
              status: 'PENDING',
              providerCaptureId: paymentId,
              ...(settlement || {}),
            },
          },
          { returnDocument: 'after' }
        );
        if (!promoted) return;

        const referenceId = String(promoted.meta?.referenceId || '').trim() || String(promoted.planId || '');
        const captureData = buildRazorpayCaptureData(promoted, payEntity, referenceId);
        const { processCapturedPayment } = require('../lib/paymentProcessor');
        const result = await processCapturedPayment(promoted, captureData, orderId);
        if (!result.success && !result.alreadyProcessed) {
          throw AppError.internal('Webhook payment processing failed', 'ERR_WEBHOOK_PROCESSING_FAILED');
        }
      });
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
