const axios = require('axios');
const Payment = require('../../../models/Payment');
const { deleteCachePattern } = require('../../../lib/redis');
const { withEntityLock } = require('../../../lib/entityLock');
const { invalidateUserCaches, invalidateUserPaymentsCaches } = require('../../../utils/userCacheInvalidation');
const AppError = require('../../../utils/AppError');
const { getAccessToken } = require('../../../lib/paypal');
const { getRazorpayConfig, getRazorpayClient } = require('../../../lib/razorpay');
const { getSettings } = require('../../../lib/settings');
const { generateInvoicePdfBuffer } = require('../../../lib/invoicePdf');
const { buildIdFilter, formatPublicEntity } = require('../../../utils/publicId');
const { writeAudit } = require('../../../middleware/audit');
const { assertStaffCanManageTarget } = require('../../../lib/roles');
const { clawbackCreditTopUpRefund, clawbackPlanRefund } = require('./payments.refundHelpers');
const { getLedger } = require('./payments.ledger.service');

const PAYPAL_HTTP_TIMEOUT_MS = 15000;
const CAPTURE_ID_REGEX = /^[A-Za-z0-9_-]{1,64}$/;

exports.getLedger = getLedger;

exports.updatePayment = async (id, data) => withEntityLock(Payment, id, 'payment:lock', 3000, async (canon) => {
  const { status, amount, currency } = data;
  const p = await Payment.findById(canon._id).populate('userId', 'publicId');
  if (!p) throw AppError.notFound('Payment not found', 'ERR_PAYMENT_NOT_FOUND');

  if (status !== undefined && status !== p.status) {
    if (status === 'COMPLETED' || status === 'REFUNDED') {
      throw AppError.badRequest(
        'Use payment capture or refund workflows instead of manual status override',
        'ERR_PAYMENT_MANUAL_STATUS_FORBIDDEN'
      );
    }
    if (['COMPLETED', 'REFUNDED', 'VOIDED', 'REFUND_REQUIRED'].includes(p.status)) {
      throw AppError.conflict(
        `Cannot transition payment from terminal status ${p.status}`,
        'ERR_PAYMENT_INVALID_STATE'
      );
    }
  }
  if ((amount !== undefined || currency !== undefined) && ['COMPLETED', 'REFUNDED', 'VOIDED', 'REFUND_REQUIRED'].includes(p.status)) {
    throw AppError.badRequest(
      'Finalized payment amounts and currencies cannot be modified',
      'ERR_PAYMENT_IMMUTABLE_FINALIZED'
    );
  }

  const originalPayment = p.toObject();
  if (status !== undefined) p.status = status;
  if (amount !== undefined) p.amount = amount;
  if (currency !== undefined) p.currency = currency;

  await p.save();
  await deleteCachePattern('admin:ledger:*');
  const targetUserPubId = p.userId?.publicId || null;
  if (targetUserPubId) {
    await invalidateUserPaymentsCaches(targetUserPubId);
  }

  const changes = {};
  if (status !== undefined && originalPayment.status !== status) changes.status = { old: originalPayment.status, new: status };
  if (amount !== undefined && originalPayment.amount !== amount) changes.amount = { old: originalPayment.amount, new: amount };
  if (currency !== undefined && originalPayment.currency !== currency) changes.currency = { old: originalPayment.currency, new: currency };

  return { p: formatPublicEntity(p.toObject(), 'payment'), changes };
}, { notFoundCode: 'ERR_PAYMENT_NOT_FOUND', errorCode: 'ERR_OPERATION_IN_PROGRESS' });

exports.getInvoice = async (id, frontendHost, protocol, { req = null, isAdmin = true } = {}) => {
  const idFilter = buildIdFilter(id);
  const p = await Payment.findOne({ ...idFilter, status: { $in: ['COMPLETED', 'REFUNDED', 'completed', 'PAID', 'paid'] } })
    .populate('planId')
    .populate('userId')
    .lean();
  if (!p) throw AppError.notFound('Invoice not found', 'ERR_INVOICE_NOT_FOUND');
  if (!isAdmin && req?.user) {
    assertStaffCanManageTarget(req, p.userId);
  }

  const plan = p.planId || null;
  const user = p.userId || p.meta?.userSnapshot || {};
  const settings = await getSettings();
  const pdfBuffer = await generateInvoicePdfBuffer(p, plan, user, settings, frontendHost, protocol);
  return { pdfBuffer, p: formatPublicEntity(p, 'payment') };
};

exports.refundPayment = async (id) => withEntityLock(Payment, id, 'payment:lock', 15000, async (canon) => {
  const p = await Payment.findById(canon._id).populate('planId').populate('userId');
  if (!p) throw AppError.notFound('Payment not found', 'ERR_PAYMENT_NOT_FOUND');
  if (!['paypal', 'razorpay'].includes(p.provider)) {
    throw AppError.badRequest('Only PayPal and Razorpay payments can be refunded', 'ERR_PAYMENT_PROVIDER_UNSUPPORTED');
  }
  if (p.status !== 'COMPLETED') {
    throw AppError.conflict(`Only COMPLETED payments can be refunded (current: ${p.status})`, 'ERR_PAYMENT_NOT_REFUNDABLE');
  }

  const captureId = String(p.providerCaptureId || '').trim();
  const captureIdRegex = p.provider === 'razorpay' ? /^pay_[A-Za-z0-9]{1,40}$/ : CAPTURE_ID_REGEX;
  if (!captureId || !captureIdRegex.test(captureId)) {
    throw AppError.badRequest('No valid capture id to refund', 'ERR_PAYMENT_CAPTURE_MISSING');
  }

  const claimed = await Payment.findOneAndUpdate(
    { _id: p._id, status: 'COMPLETED', 'meta.refundInProgress': { $ne: true } },
    { $set: { 'meta.refundInProgress': true } },
    { returnDocument: 'after' }
  );
  if (!claimed) {
    throw AppError.conflict('Refund is already in progress or payment is no longer refundable', 'ERR_PAYMENT_NOT_REFUNDABLE');
  }

  try {
    if (p.provider === 'razorpay') {
      const cfg = await getRazorpayConfig({ requireEnabled: true });
      const client = getRazorpayClient(cfg);
      await client.payments.refund(captureId, {});
    } else {
      const { token, baseUrl } = await getAccessToken();
      await axios.post(
        `${baseUrl}/v2/payments/captures/${encodeURIComponent(captureId)}/refund`,
        {},
        { headers: { Authorization: `Bearer ${token}` }, timeout: PAYPAL_HTTP_TIMEOUT_MS }
      );
    }
  } catch (refundErr) {
    await Payment.updateOne({ _id: p._id }, { $unset: { 'meta.refundInProgress': 1 } });
    throw refundErr;
  }

  try {
    await Payment.updateOne(
      { _id: p._id },
      { $set: { status: 'REFUNDED', 'meta.refundedAt': new Date() }, $unset: { 'meta.refundInProgress': 1 } }
    );
  } catch (dbErr) {
    process.stderr.write(`[AdminPayments] CRITICAL refund reconciliation required for ${p.publicId} (${captureId}): ${dbErr?.message || dbErr}\n`);
    await writeAudit('system', 'admin.payment.refund_reconciliation_required', 'payment', p.publicId, {
      severity: 'CRITICAL',
      provider: p.provider,
      providerCaptureId: captureId,
      targetUserId: p.userId?.publicId || null,
      error: dbErr?.message || String(dbErr),
    }).catch((auditErr) => {
      process.stderr.write(`[AdminPayments] Reconciliation audit failed: ${auditErr?.message || auditErr}\n`);
    });
    throw AppError.internal('Gateway refund succeeded but database update failed; reconciliation required', 'ERR_PAYMENT_RECONCILIATION_REQUIRED');
  }

  const changes = { status: { old: 'COMPLETED', new: 'REFUNDED' } };
  try {
    if (p.itemType === 'credit_topup') await clawbackCreditTopUpRefund(p, p.userId, changes);
    else await clawbackPlanRefund(p, changes);
  } catch (clawbackErr) {
    process.stderr.write(`[AdminPayments] Refund clawback failed for ${p.publicId}: ${clawbackErr?.message || clawbackErr}\n`);
    await writeAudit('system', 'admin.payment.refund_clawback_failed', 'payment', p.publicId, {
      error: clawbackErr?.message || String(clawbackErr),
      targetUserId: p.userId?.publicId || null,
    }).catch((auditErr) => {
      process.stderr.write(`[AdminPayments] Clawback audit failed: ${auditErr?.message || auditErr}\n`);
    });
  }

  p.status = 'REFUNDED';
  const refundUserPubId = p.userId?.publicId || null;
  const refundOps = [deleteCachePattern('admin:ledger:*')];
  if (refundUserPubId) {
    refundOps.push(invalidateUserCaches(refundUserPubId));
  }
  await Promise.allSettled(refundOps);

  if (p.userId?.email) {
    const { safeSendEmail, buildActionUrl, formatCurrencyDisplay } = require('../../../lib/emailNotifications');
    const settings = await require('../../../lib/settings').getSettings();
    const prefix = settings?.payments?.invoice?.invoicePrefix || settings?.payments?.paypal?.invoicePrefix || 'INV-';
    const adj = Object.entries(changes)
      .filter(([k]) => k !== 'status')
      .map(([k, v]) => `${k}: ${v.old} -> ${v.new}`)
      .join(', ') || 'Payment marked refunded';
    await safeSendEmail('paymentRefunded', p.userId.email, {
      username: p.userId.username || 'User',
      amount: await formatCurrencyDisplay(p.amount, p.currency),
      invoiceId: `${prefix}${String(p.publicId).slice(-8).toUpperCase()}`,
      paymentMethod: String(p.provider || '').charAt(0).toUpperCase() + String(p.provider || '').slice(1),
      refundId: p.providerCaptureId || p.providerOrderId || p.publicId,
      adjustmentSummary: adj,
      reason: 'Refunded by administrator',
      actionUrl: buildActionUrl('/profile?tab=invoices'),
    });
  }

  return { p: formatPublicEntity(p.toObject(), 'payment'), changes };
}, { notFoundCode: 'ERR_PAYMENT_NOT_FOUND', errorCode: 'ERR_OPERATION_IN_PROGRESS' });

exports.voidPayment = async (id) => withEntityLock(Payment, id, 'payment:lock', 3000, async (canon) => {
  const p = await Payment.findById(canon._id).populate('userId', 'publicId');
  if (!p) throw AppError.notFound('Payment not found', 'ERR_PAYMENT_NOT_FOUND');
  if (!['paypal', 'razorpay'].includes(p.provider)) {
    throw AppError.badRequest('Only PayPal and Razorpay payments can be voided', 'ERR_PAYMENT_PROVIDER_UNSUPPORTED');
  }
  if (p.status === 'COMPLETED') throw AppError.badRequest('Use refund for completed payments', 'ERR_PAYMENT_VOID_COMPLETED');
  if (p.status !== 'CREATED') {
    throw AppError.conflict(`Cannot void payment in status ${p.status}`, 'ERR_PAYMENT_INVALID_STATE');
  }

  const changes = { status: { old: p.status, new: 'VOIDED' } };
  p.status = 'VOIDED';
  await p.save();
  const voidUserPubId = p.userId?.publicId || null;
  const voidOps = [deleteCachePattern('admin:ledger:*')];
  if (voidUserPubId) {
    voidOps.push(invalidateUserCaches(voidUserPubId));
  }
  await Promise.allSettled(voidOps);

  return { p: formatPublicEntity(p.toObject(), 'payment'), changes };
}, { notFoundCode: 'ERR_PAYMENT_NOT_FOUND', errorCode: 'ERR_OPERATION_IN_PROGRESS' });
