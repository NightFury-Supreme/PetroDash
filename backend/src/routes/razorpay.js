const express = require('express');
const { createRateLimiter } = require('../middleware/rateLimit');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { writeAudit } = require('../middleware/audit');
const { logUserActivity } = require('../middleware/userActivity');
const User = require('../models/User');
const Payment = require('../models/Payment');
const {
  getRazorpayConfig,
  getRazorpayClient,
  verifyPaymentSignature,
  buildRazorpayCaptureData,
  extractRazorpaySettlement,
  describeRazorpayError,
} = require('../lib/razorpay');
const { withLock } = require('../utils/lock');
const AppError = require('../utils/AppError');
const { buildIdFilter } = require('../utils/publicId');
const { extractUserId } = require('../utils/controllerHelpers');
const { toRazorpaySubunits } = require('../config/currencies');
const { handleCreateRazorpayTopUpOrder } = require('./razorpayTopUp');
const { handleCreateRazorpayPlanOrder } = require('./razorpayPlan');

const router = express.Router();

const ORDER_ID_REGEX = /^order_[A-Za-z0-9]{1,40}$/;
const PAYMENT_ID_REGEX = /^pay_[A-Za-z0-9]{1,40}$/;
const SIGNATURE_REGEX = /^[a-f0-9]{64}$/i;

async function fetchPaidPaymentEntity(client, paymentId, orderId, expectedSubunits, currency) {
  let payEntity;
  try {
    payEntity = await client.payments.fetch(paymentId);
  } catch (fetchErr) {
    process.stderr.write(`[Razorpay] Fetch payment failed for ${paymentId}: ${describeRazorpayError(fetchErr)}\n`);
    throw AppError.badRequest('Razorpay payment verification failed', 'ERR_RAZORPAY_GATEWAY');
  }
  if (!payEntity || typeof payEntity !== 'object') {
    throw AppError.badRequest('Razorpay payment not found', 'ERR_RAZORPAY_GATEWAY');
  }
  if (String(payEntity.order_id || '') !== orderId) {
    throw AppError.badRequest('Payment does not belong to this order', 'ERR_PAYMENT_MISMATCH');
  }
  if (String(payEntity.currency || '').toUpperCase() !== currency) {
    throw AppError.badRequest('Payment currency mismatch', 'ERR_PAYMENT_MISMATCH');
  }
  if (Number(payEntity.amount) !== Number(expectedSubunits)) {
    throw AppError.badRequest('Payment amount mismatch', 'ERR_PAYMENT_MISMATCH');
  }

  let status = String(payEntity.status || '').toLowerCase();
  if (status === 'authorized') {
    try {
      payEntity = await client.payments.capture(paymentId, Number(payEntity.amount), currency);
      status = String(payEntity?.status || '').toLowerCase();
    } catch (captureErr) {
      process.stderr.write(`[Razorpay] Capture failed for ${paymentId}: ${describeRazorpayError(captureErr)}\n`);
      throw AppError.badRequest('Razorpay payment capture failed', 'ERR_RAZORPAY_GATEWAY');
    }
  }
  if (status !== 'captured') {
    throw AppError.badRequest(`Payment not completed (status: ${status || 'unknown'})`, 'ERR_PAYMENT_INCOMPLETE');
  }
  return payEntity;
}

router.get('/test', requireAdmin, async (_req, res, next) => {
  try {
    const cfg = await getRazorpayConfig({ requireEnabled: true });
    const client = getRazorpayClient(cfg);
    await client.orders.all({ count: 1 });
    res.json({ ok: true });
  } catch (err) {
    if (err instanceof AppError) return next(err);
    process.stderr.write(`[Razorpay] Config test failed: ${describeRazorpayError(err)}\n`);
    next(AppError.badRequest('Failed to authenticate with Razorpay', 'ERR_RAZORPAY_CONFIG', { needsConfiguration: true }));
  }
});

router.post('/create-order', requireAuth, createRateLimiter(10, 60 * 1000, { prefix: 'rl:razorpay:create:' }), async (req, res, next) => {
  try {
    const userId = extractUserId(req);
    if (!userId) throw AppError.unauthorized();

    const userDoc = await User.findOne(buildIdFilter(userId)).select('_id publicId username email firstName lastName').lean();
    if (!userDoc) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

    const { planId, topUpAmount, billingCycle = 'monthly', couponCode, currency } = req.body || {};
    if (topUpAmount !== undefined) {
      return await handleCreateRazorpayTopUpOrder(req, res, { userDoc, topUpAmount, couponCode, currency });
    }
    if (!planId) throw AppError.badRequest('planId is required', 'ERR_REQUIRED_FIELD');

    return await handleCreateRazorpayPlanOrder(req, res, { userDoc, planId, billingCycle, couponCode, currency });
  } catch (e) {
    next(e instanceof AppError ? e : AppError.internal('Failed to create Razorpay order', 'ERR_RAZORPAY_ORDER_CREATION'));
  }
});

router.post('/cancel-order', requireAuth, createRateLimiter(20, 60 * 1000, { prefix: 'rl:razorpay:cancel:' }), async (req, res, next) => {
  try {
    const userId = extractUserId(req);
    if (!userId) throw AppError.unauthorized();

    const userDoc = await User.findOne(buildIdFilter(userId)).select('_id').lean();
    if (!userDoc) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

    const { orderId } = req.body || {};
    if (!orderId) throw AppError.badRequest('orderId is required', 'ERR_REQUIRED_FIELD');

    const sanitizedOrderId = String(orderId).trim();
    if (!ORDER_ID_REGEX.test(sanitizedOrderId)) {
      throw AppError.badRequest('Invalid orderId format', 'ERR_INVALID_ORDER_ID');
    }

    const cancelOutcome = await withLock(`razorpay:order:${sanitizedOrderId}`, 5000, async () => {
      const updateRes = await Payment.updateOne(
        { provider: 'razorpay', providerOrderId: sanitizedOrderId, userId: userDoc._id, status: 'CREATED' },
        { $set: { status: 'VOIDED' } }
      );
      if (updateRes.matchedCount > 0) {
        return { voided: true, status: 'VOIDED' };
      }
      const existing = await Payment.findOne(
        { provider: 'razorpay', providerOrderId: sanitizedOrderId, userId: userDoc._id }
      ).select('status').lean();
      return { voided: false, status: existing?.status || null };
    });

    if (cancelOutcome.voided) {
      await logUserActivity(req, 'shop.payment.cancel', { orderId: sanitizedOrderId, provider: 'razorpay' });
      await writeAudit(req, 'shop.payment.cancel', 'payment', sanitizedOrderId, { provider: 'razorpay' });
    }
    return res.json({ success: cancelOutcome.voided, voided: cancelOutcome.voided, status: cancelOutcome.status });
  } catch (e) {
    next(e instanceof AppError ? e : AppError.internal('Failed to cancel order', 'ERR_RAZORPAY_ORDER_CANCELLATION'));
  }
});

router.post('/verify-payment', requireAuth, createRateLimiter(10, 60 * 1000, { prefix: 'rl:razorpay:verify:' }), async (req, res, next) => {
  try {
    const userId = extractUserId(req);
    if (!userId) throw AppError.unauthorized();

    const userDoc = await User.findOne(buildIdFilter(userId)).select('_id').lean();
    if (!userDoc) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    const orderId = String(razorpay_order_id || '').trim();
    const paymentId = String(razorpay_payment_id || '').trim();
    const signature = String(razorpay_signature || '').trim();

    if (!orderId || !paymentId || !signature) {
      throw AppError.badRequest('razorpay_order_id, razorpay_payment_id and razorpay_signature are required', 'ERR_REQUIRED_FIELD');
    }
    if (!ORDER_ID_REGEX.test(orderId) || !PAYMENT_ID_REGEX.test(paymentId) || !SIGNATURE_REGEX.test(signature)) {
      throw AppError.badRequest('Invalid Razorpay payment payload', 'ERR_INVALID_PAYMENT_PAYLOAD');
    }

    const cfg = await getRazorpayConfig({ requireEnabled: true });

    const payload = await withLock(`razorpay:order:${orderId}`, 15000, async () => {
      const payment = await Payment.findOne({ provider: 'razorpay', providerOrderId: orderId });
      if (!payment) throw AppError.badRequest('Unknown order — not created through this system', 'ERR_ORDER_UNKNOWN');
      if (String(payment.userId) !== String(userDoc._id)) throw AppError.forbidden('Forbidden', 'ERR_FORBIDDEN');

      if (payment.status === 'COMPLETED') {
        const { calculateUserTotalResources } = require('../utils/resourceCalculator');
        const freshUser = await User.findById(payment.userId).lean();
        const { totalResources } = await calculateUserTotalResources(freshUser);
        return {
          ok: true,
          alreadyProcessed: true,
          paymentId: payment.publicId,
          user: { coins: freshUser?.coins, resources: totalResources, baseResources: freshUser?.resources },
        };
      }
      if (!['CREATED', 'PENDING', 'FAILED'].includes(payment.status)) {
        throw AppError.conflict(`Order is already ${payment.status}`, 'ERR_PAYMENT_INVALID_STATE');
      }

      const signatureOk = verifyPaymentSignature(orderId, paymentId, signature, cfg.keySecret);
      if (!signatureOk) {
        throw AppError.badRequest('Invalid payment signature', 'ERR_RAZORPAY_SIGNATURE');
      }

      const currency = String(payment.currency || 'USD').toUpperCase();
      const expectedSubunits = toRazorpaySubunits(payment.amount, currency);
      const client = getRazorpayClient(cfg);
      const payEntity = await fetchPaidPaymentEntity(client, paymentId, orderId, expectedSubunits, currency);

      let orderEntity = null;
      try {
        orderEntity = await client.orders.fetch(orderId);
      } catch (orderErr) {
        process.stderr.write(`[Razorpay] Fetch order failed for ${orderId}: ${describeRazorpayError(orderErr)}\n`);
      }
      const notes = orderEntity?.notes || {};
      const metaRef = String(payment.meta?.referenceId || '').trim();
      const noteRef = String(notes.referenceId || notes.planId || '').trim();
      if (metaRef && noteRef && metaRef !== noteRef) {
        throw AppError.badRequest('Order reference mismatch', 'ERR_PAYMENT_MISMATCH');
      }
      const referenceId = metaRef || noteRef || String(payment.planId || '');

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
      if (!promoted) {
        const latest = await Payment.findById(payment._id).lean();
        if (latest?.status === 'COMPLETED') {
          const { calculateUserTotalResources } = require('../utils/resourceCalculator');
          const freshUser = await User.findById(payment.userId).lean();
          const { totalResources } = await calculateUserTotalResources(freshUser);
          return {
            ok: true,
            alreadyProcessed: true,
            paymentId: latest.publicId,
            user: { coins: freshUser?.coins, resources: totalResources, baseResources: freshUser?.resources },
          };
        }
        throw AppError.conflict(`Order is already ${latest?.status || 'UPDATED'}`, 'ERR_PAYMENT_INVALID_STATE');
      }

      const captureData = buildRazorpayCaptureData(promoted, payEntity, referenceId);
      const { processCapturedPayment } = require('../lib/paymentProcessor');
      const result = await processCapturedPayment(promoted, captureData, orderId);
      if (!result.success) {
        throw AppError.badRequest(result.error || 'Failed to process payment', 'ERR_PAYMENT_FAILED');
      }

      await logUserActivity(req, 'shop.payment.verify', { orderId, paymentId, status: 'COMPLETED' });
      await writeAudit(req, 'shop.payment.verify', 'payment', payment.publicId, { orderId, paymentId, status: 'COMPLETED' });

      const { calculateUserTotalResources } = require('../utils/resourceCalculator');
      const { totalResources } = await calculateUserTotalResources(result.user);

      return {
        ok: true,
        paymentId: payment.publicId,
        order: captureData,
        user: {
          coins: result.user.coins,
          resources: totalResources,
          baseResources: result.user.resources,
        },
      };
    });

    return res.json(payload);
  } catch (e) {
    next(e instanceof AppError ? e : AppError.internal('Failed to verify payment', 'ERR_RAZORPAY_ORDER_CAPTURE'));
  }
});

module.exports = router;
