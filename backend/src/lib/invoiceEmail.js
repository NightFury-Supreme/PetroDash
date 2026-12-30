const User = require('../models/User');
const { getSettings } = require('./settings');
const { generateInvoicePdfBuffer } = require('./invoicePdf');
const {
  getFrontendBase,
  buildActionUrl,
  formatDateTimeUtc,
  formatCurrencyDisplay,
  safeSendEmail,
} = require('./emailNotifications');

async function buildInvoiceMeta(claimedPayment, freshUser, plan = null) {
  const settings = await getSettings();
  const frontendUrl = getFrontendBase();
  const pdfBuffer = await generateInvoicePdfBuffer(claimedPayment, plan, freshUser, settings, frontendUrl, 'https');
  const prefix = settings?.payments?.invoice?.invoicePrefix || settings?.payments?.paypal?.invoicePrefix || 'INV-';
  const invoiceId = `${prefix}${String(claimedPayment.publicId).slice(-8).toUpperCase()}`;
  const amount = await formatCurrencyDisplay(claimedPayment.amount || 0, claimedPayment.currency || 'USD');
  const paymentMethod = String(claimedPayment.provider || '').charAt(0).toUpperCase() + String(claimedPayment.provider || '').slice(1);
  const transactionId = claimedPayment.providerCaptureId || claimedPayment.providerOrderId || 'N/A';
  return { pdfBuffer, invoiceId, amount, paymentMethod, transactionId, frontendUrl };
}

async function sendPlanInvoiceEmail(claimedPayment, plan, userId, options = {}) {
  try {
    const freshUser = await User.findById(userId).lean();
    if (!freshUser?.email) return;
    const { pdfBuffer, invoiceId, amount, paymentMethod, transactionId, frontendUrl } = await buildInvoiceMeta(claimedPayment, freshUser, plan);
    const interval = claimedPayment.meta?.billingCycle
      ? String(claimedPayment.meta.billingCycle).charAt(0).toUpperCase() + String(claimedPayment.meta.billingCycle).slice(1)
      : (plan.interval || 'One-time');
    const isSub = Boolean(options.isSubscription || claimedPayment.meta?.isSubscription);
    const cycleNumber = Number(options.cycleNumber || claimedPayment.meta?.cycleNumber || 0);
    const templateKey = isSub ? (cycleNumber > 1 ? 'subscriptionCharged' : 'subscriptionActivated') : 'planPurchased';

    await safeSendEmail(
      templateKey,
      freshUser.email,
      {
        username: freshUser.username,
        planName: plan.name,
        planDescription: plan.description || '',
        amount,
        interval,
        invoiceId,
        transactionId,
        paymentMethod,
        subscriptionId: options.subscriptionId || claimedPayment.meta?.subscriptionId || 'N/A',
        cycleNumber: cycleNumber || 1,
        nextBillingAt: formatDateTimeUtc(options.nextBillingAt),
        cpu: plan.productContent?.recurrentResources?.cpuPercent || 0,
        ram: plan.productContent?.recurrentResources?.memoryMb || 0,
        disk: plan.productContent?.recurrentResources?.diskMb || 0,
        databases: plan.productContent?.databases || 0,
        servers: plan.productContent?.serverLimit || 0,
        backups: plan.productContent?.backups || 0,
        frontendUrl,
        actionUrl: buildActionUrl('/shop'),
      },
      [{ filename: `invoice-${claimedPayment.publicId}.pdf`, content: pdfBuffer, contentType: 'application/pdf' }]
    );
  } catch (mailErr) {
    process.stderr.write(`[Payment] invoice email failed for ${claimedPayment.publicId}: ${mailErr.message}\n`);
  }
}

async function sendTopUpInvoiceEmail(claimedPayment, userDoc, coinsAdded, newBalance) {
  try {
    const freshUser = userDoc?.email ? userDoc : await User.findById(claimedPayment.userId).lean();
    if (!freshUser?.email) return;
    const { pdfBuffer, invoiceId, amount, paymentMethod, transactionId, frontendUrl } = await buildInvoiceMeta(claimedPayment, freshUser, null);
    await safeSendEmail(
      'creditTopUp',
      freshUser.email,
      {
        username: freshUser.username,
        amount,
        coinsAdded,
        newBalance,
        invoiceId,
        paymentMethod,
        transactionId,
        frontendUrl,
      },
      [{ filename: `invoice-${claimedPayment.publicId}.pdf`, content: pdfBuffer, contentType: 'application/pdf' }]
    );
  } catch (mailErr) {
    process.stderr.write(`[Payment] top-up invoice email failed for ${claimedPayment.publicId}: ${mailErr.message}\n`);
  }
}

module.exports = { sendPlanInvoiceEmail, sendTopUpInvoiceEmail };
