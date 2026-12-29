const { getCurrencyDecimals } = require('../config/currencies');

function maskVpa(vpa) {
  const s = String(vpa || '').trim();
  const at = s.indexOf('@');
  if (at <= 0) return '';
  const local = s.slice(0, at);
  const handle = s.slice(at);
  const visible = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${visible}***${handle}`;
}

function maskContact(contact) {
  const digits = String(contact || '').replace(/\D/g, '');
  if (digits.length < 4) return '';
  return `****${digits.slice(-4)}`;
}

function safeSubunitToMajor(rawAmount, currency) {
  const num = Number(rawAmount);
  if (!Number.isFinite(num) || num <= 0) return null;
  const decimals = getCurrencyDecimals(currency);
  return Number((num / (10 ** decimals)).toFixed(decimals));
}

function formatMethodLabel(details, provider) {
  if (!details) return String(provider || '').toUpperCase() || 'Payment';
  if (details.cardNetwork && details.cardLast4) {
    return `${details.cardNetwork} •••• ${details.cardLast4}`;
  }
  if (details.cardLast4) return `Card •••• ${details.cardLast4}`;
  if (details.upiMasked) return `UPI (${details.upiMasked})`;
  if (details.bank) return `Netbanking (${details.bank})`;
  if (details.wallet) return `Wallet (${details.wallet})`;
  if (details.method) return String(details.method).toUpperCase();
  return String(provider || '').charAt(0).toUpperCase() + String(provider || '').slice(1);
}

function extractPayPalProviderDetails(captureData) {
  const unit = captureData?.purchase_units?.[0] || {};
  const capture = unit?.payments?.captures?.[0] || {};
  const breakdown = capture?.seller_receivable_breakdown || {};
  const payer = captureData?.payer || {};
  const nameParts = [payer?.name?.given_name, payer?.name?.surname].filter(Boolean);
  const methodSource = captureData?.payment_source?.paypal ? 'paypal' : (captureData?.payment_source?.card ? 'card' : 'paypal');
  const card = captureData?.payment_source?.card || {};
  const grossCurr = String(capture?.amount?.currency_code || unit?.amount?.currency_code || '').toUpperCase();

  const userDetails = {
    provider: 'paypal',
    method: methodSource,
    cardLast4: card?.last_digits ? String(card.last_digits).slice(-4) : '',
    cardNetwork: card?.brand ? String(card.brand) : '',
    cardType: card?.type ? String(card.type).toLowerCase() : '',
    upiMasked: '',
    bank: '',
    wallet: '',
    acquirerRef: capture?.id ? String(capture.id) : '',
    payerCountry: payer?.address?.country_code ? String(payer.address.country_code).toUpperCase() : '',
    payerId: payer?.payer_id ? String(payer.payer_id) : '',
    captureStatus: String(capture?.status || captureData?.status || '').toUpperCase(),
    capturedAt: capture?.create_time || captureData?.update_time || new Date().toISOString(),
    international: false,
  };
  userDetails.methodLabel = formatMethodLabel(userDetails, 'paypal');

  const adminDetails = {
    payerEmail: payer?.email_address ? String(payer.email_address) : '',
    payerName: nameParts.join(' '),
    payerContactMasked: '',
    feeAmount: Number.isFinite(Number(breakdown?.paypal_fee?.value)) ? Number(breakdown.paypal_fee.value) : null,
    feeCurrency: breakdown?.paypal_fee?.currency_code ? String(breakdown.paypal_fee.currency_code).toUpperCase() : null,
    taxAmount: null,
    netAmount: Number.isFinite(Number(breakdown?.net_amount?.value)) ? Number(breakdown.net_amount.value) : null,
    netCurrency: breakdown?.net_amount?.currency_code ? String(breakdown.net_amount.currency_code).toUpperCase() : null,
    settlementAmount: Number.isFinite(Number(breakdown?.receivable_amount?.value))
      ? Number(breakdown.receivable_amount.value)
      : (Number.isFinite(Number(breakdown?.net_amount?.value)) ? Number(breakdown.net_amount.value) : null),
    settlementCurrency: breakdown?.receivable_amount?.currency_code
      ? String(breakdown.receivable_amount.currency_code).toUpperCase()
      : (grossCurr || null),
  };

  return { userDetails, adminDetails };
}

function extractRazorpayProviderDetails(payEntity) {
  const curr = String(payEntity?.currency || 'USD').toUpperCase();
  const baseCurr = String(payEntity?.base_currency || '').trim().toUpperCase();
  const settlementCurr = /^[A-Z]{3}$/.test(baseCurr) ? baseCurr : curr;
  const acq = payEntity?.acquirer_data || {};
  const card = payEntity?.card || {};
  const acquirerRef = String(
    acq.rrn || acq.upi_transaction_id || acq.bank_transaction_id || acq.auth_code || ''
  ).trim();

  const userDetails = {
    provider: 'razorpay',
    method: payEntity?.method ? String(payEntity.method).toLowerCase() : '',
    cardLast4: card?.last4 ? String(card.last4).slice(-4) : '',
    cardNetwork: card?.network ? String(card.network) : '',
    cardType: card?.type ? String(card.type).toLowerCase() : '',
    upiMasked: payEntity?.vpa ? maskVpa(payEntity.vpa) : '',
    bank: payEntity?.bank ? String(payEntity.bank) : '',
    wallet: payEntity?.wallet ? String(payEntity.wallet) : '',
    acquirerRef,
    payerCountry: '',
    payerId: '',
    captureStatus: String(payEntity?.status || '').toUpperCase(),
    capturedAt: payEntity?.created_at ? new Date(Number(payEntity.created_at) * 1000).toISOString() : new Date().toISOString(),
    international: Boolean(payEntity?.international || card?.international),
  };
  userDetails.methodLabel = formatMethodLabel(userDetails, 'razorpay');

  const adminDetails = {
    payerEmail: payEntity?.email ? String(payEntity.email) : '',
    payerName: card?.name ? String(card.name) : '',
    payerContactMasked: payEntity?.contact ? maskContact(payEntity.contact) : '',
    feeAmount: safeSubunitToMajor(payEntity?.fee, settlementCurr),
    feeCurrency: payEntity?.fee ? settlementCurr : null,
    taxAmount: safeSubunitToMajor(payEntity?.tax, settlementCurr),
    netAmount: payEntity?.base_amount && payEntity?.fee
      ? Number(((safeSubunitToMajor(payEntity.base_amount, settlementCurr) || 0) - (safeSubunitToMajor(payEntity.fee, settlementCurr) || 0)).toFixed(getCurrencyDecimals(settlementCurr)))
      : null,
    netCurrency: payEntity?.base_amount && payEntity?.fee ? settlementCurr : null,
    settlementAmount: safeSubunitToMajor(payEntity?.base_amount, settlementCurr),
    settlementCurrency: /^[A-Z]{3}$/.test(baseCurr) ? baseCurr : null,
  };

  return { userDetails, adminDetails };
}

function extractProviderDetails(provider, captureData) {
  if (provider === 'razorpay' && captureData?._razorpayEntity) {
    return extractRazorpayProviderDetails(captureData._razorpayEntity);
  }
  if (provider === 'paypal') {
    return extractPayPalProviderDetails(captureData);
  }
  return { userDetails: null, adminDetails: null };
}

function buildUserLogPaymentFields(claimedPayment, userDetails) {
  const meta = claimedPayment?.meta || {};
  const isConverted = Boolean(claimedPayment?.baseCurrency && claimedPayment.baseCurrency !== claimedPayment.currency);
  return {
    paymentId: claimedPayment?.publicId || null,
    orderId: claimedPayment?.providerOrderId || null,
    captureId: claimedPayment?.providerCaptureId || null,
    provider: claimedPayment?.provider || null,
    paymentMethod: userDetails?.methodLabel || claimedPayment?.provider || null,
    reference: userDetails?.acquirerRef || undefined,
    amount: `${claimedPayment?.amount ?? 0} ${claimedPayment?.currency || 'USD'}`,
    baseAmount: isConverted ? `${claimedPayment.baseAmount} ${claimedPayment.baseCurrency}` : undefined,
    exchangeRate: isConverted ? claimedPayment.exchangeRate : undefined,
    couponCode: meta.couponCode || undefined,
    discountAmount: meta.discountAmount > 0 ? meta.discountAmount : undefined,
  };
}

function buildAdminAuditPaymentFields(claimedPayment, userDetails, adminDetails) {
  const meta = claimedPayment?.meta || {};
  return {
    provider: claimedPayment?.provider || null,
    orderId: claimedPayment?.providerOrderId || null,
    captureId: claimedPayment?.providerCaptureId || null,
    amount: claimedPayment?.amount ?? 0,
    currency: claimedPayment?.currency || 'USD',
    baseAmount: claimedPayment?.baseAmount ?? null,
    baseCurrency: claimedPayment?.baseCurrency ?? null,
    exchangeRate: claimedPayment?.exchangeRate ?? null,
    rateSource: meta.rateSource || undefined,
    markupPercent: meta.markupPercent || undefined,
    roundingMode: meta.roundingMode || undefined,
    couponCode: meta.couponCode || undefined,
    discountAmount: meta.discountAmount > 0 ? meta.discountAmount : undefined,
    paymentMethod: userDetails?.methodLabel || undefined,
    acquirerRef: userDetails?.acquirerRef || undefined,
    international: userDetails?.international || undefined,
    payerCountry: userDetails?.payerCountry || undefined,
    payerId: userDetails?.payerId || undefined,
    payerEmail: adminDetails?.payerEmail || undefined,
    payerName: adminDetails?.payerName || undefined,
    payerContactMasked: adminDetails?.payerContactMasked || undefined,
    feeAmount: adminDetails?.feeAmount ?? undefined,
    feeCurrency: adminDetails?.feeCurrency || undefined,
    taxAmount: adminDetails?.taxAmount ?? undefined,
    netAmount: adminDetails?.netAmount ?? undefined,
    netCurrency: adminDetails?.netCurrency || undefined,
    settlementAmount: adminDetails?.settlementAmount ?? claimedPayment?.settlementAmount ?? undefined,
    settlementCurrency: adminDetails?.settlementCurrency || claimedPayment?.settlementCurrency || undefined,
  };
}

module.exports = {
  maskVpa,
  maskContact,
  formatMethodLabel,
  extractPayPalProviderDetails,
  extractRazorpayProviderDetails,
  extractProviderDetails,
  buildUserLogPaymentFields,
  buildAdminAuditPaymentFields,
};
