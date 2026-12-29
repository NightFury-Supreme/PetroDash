const User = require('../models/User');
const { sendMailTemplate } = require('./mail');

async function sendPlanInvoiceEmail(claimedPayment, plan, userId) {
  try {
    const freshUser = await User.findById(userId).lean();
    if (!freshUser?.email) return;
    const { getSettings } = require('./settings');
    const settings = await getSettings();
    const { generateInvoicePdfBuffer } = require('./invoicePdf');
    const frontendHost = process.env.FRONTEND_URL || '';
    const pdfBuffer = await generateInvoicePdfBuffer(claimedPayment, plan, freshUser, settings, frontendHost, 'https');
    const paymentPubId = claimedPayment.publicId;
    const currency = claimedPayment.currency || 'USD';
    const formatter = new Intl.NumberFormat(settings?.payments?.paypal?.currencyLocale || 'en-US', { style: 'currency', currency });
    const prefix = settings?.payments?.invoice?.invoicePrefix || settings?.payments?.paypal?.invoicePrefix || 'INV-';
    let frontendUrl = process.env.FRONTEND_URL || process.env.BACKEND_URL || '';
    if (frontendUrl && !frontendUrl.startsWith('http')) frontendUrl = `https://${frontendUrl}`;

    await sendMailTemplate({
      to: freshUser.email,
      templateKey: 'planPurchased',
      attachments: [{ filename: `invoice-${paymentPubId}.pdf`, content: pdfBuffer, contentType: 'application/pdf' }],
      data: {
        username: freshUser.username,
        planName: plan.name,
        planDescription: plan.description || '',
        amount: formatter.format(claimedPayment.amount || 0),
        interval: claimedPayment.meta?.billingCycle
          ? String(claimedPayment.meta.billingCycle).charAt(0).toUpperCase() + String(claimedPayment.meta.billingCycle).slice(1)
          : (plan.interval || 'One-time'),
        invoiceId: `${prefix}${String(paymentPubId).slice(-8).toUpperCase()}`,
        transactionId: claimedPayment.providerCaptureId || claimedPayment.providerOrderId || 'N/A',
        paymentMethod: String(claimedPayment.provider || '').charAt(0).toUpperCase() + String(claimedPayment.provider || '').slice(1),
        cpu: plan.productContent?.recurrentResources?.cpuPercent || 0,
        ram: plan.productContent?.recurrentResources?.memoryMb || 0,
        disk: plan.productContent?.recurrentResources?.diskMb || 0,
        databases: plan.productContent?.databases || 0,
        servers: plan.productContent?.serverLimit || 0,
        backups: plan.productContent?.backups || 0,
        frontendUrl,
      },
    });
  } catch (mailErr) {
    process.stderr.write(`[Payment] invoice email failed for ${claimedPayment.publicId}: ${mailErr.message}\n`);
  }
}

module.exports = { sendPlanInvoiceEmail };
