const Payment = require('../../models/Payment');
const Plan = require('../../models/Plan');
const User = require('../../models/User');
const { getSettings } = require('../../lib/settings');
const { getOrSetCache } = require('../../lib/redis');
const { getCacheVersion } = require('../../utils/cacheVersion');
const { generateInvoicePdfBuffer } = require('../../lib/invoicePdf');
const AppError = require('../../utils/AppError');
const { buildIdFilter } = require('../../utils/publicId');

async function getUserPayments(userId, query) {
  const paginate = String(query.paginate || '').toLowerCase() === 'true';
  let page = Math.max(1, parseInt(String(query.page || '1')) || 1);
  let pageSize = Math.max(1, Math.min(100, parseInt(String(query.pageSize || '20')) || 20));

  const payVer = await getCacheVersion(`payments:mine:${userId}`);
  const cacheKey = `payments:mine:${userId}:v${payVer}:${paginate ? `p${page}:s${pageSize}` : 'all'}`;

  return getOrSetCache(cacheKey, async () => {
    const user = await User.findOne(buildIdFilter(userId)).select('_id').lean();
    if (!user) return paginate ? { data: [], meta: { total: 0, page, pageSize } } : [];
    const uid = user._id;

    const baseQuery = {
      userId: uid,
      status: { $in: ['COMPLETED', 'FAILED', 'REFUNDED'] }
    };
    
    let q = Payment.find(baseQuery).sort({ createdAt: -1 }).populate('planId', 'name interval publicId').lean();

    if (paginate) q = q.skip((page - 1) * pageSize).limit(pageSize);

    const [list, total] = await Promise.all([
      q,
      paginate ? Payment.countDocuments(baseQuery) : Promise.resolve(0)
    ]);
    
    const out = list.map(p => {
      const planObj = p.planId && typeof p.planId === 'object' ? p.planId : null;
      return {
        id: p.publicId,
        provider: p.provider,
        providerOrderId: p.providerOrderId,
        providerCaptureId: p.providerCaptureId,
        itemType: p.itemType || 'plan',
        creditsToCredit: p.itemType === 'credit_topup' ? Number(p.meta?.creditsToCredit || 0) : null,
        planId: planObj?.publicId || null,
        plan: planObj ? { name: planObj.name, interval: planObj.interval, id: planObj.publicId } : null,
        amount: p.amount,
        currency: p.currency,
        baseAmount: p.baseAmount ?? null,
        baseCurrency: p.baseCurrency ?? null,
        exchangeRate: p.exchangeRate ?? null,
        rateTimestamp: p.rateTimestamp ?? null,
        paymentMethod: p.meta?.providerDetails?.methodLabel || null,
        reference: p.meta?.providerDetails?.acquirerRef || null,
        isSubscription: Boolean(p.meta?.isSubscription),
        subscriptionId: p.meta?.subscriptionId || null,
        billingCycle: p.meta?.billingCycle || null,
        cycleNumber: p.meta?.cycleNumber ?? null,
        status: p.status,
        createdAt: p.createdAt,
      };
    });

    return paginate ? { data: out, meta: { total, page, pageSize } } : out;
  }, 30);
}

async function getInvoicePdf(paymentId, userId, userContext, frontendHost, protocol) {
  const userDoc = await User.findOne(buildIdFilter(userId)).select('_id username email firstName lastName').lean();
  if (!userDoc) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
  const uid = userDoc._id;

  const idFilter = buildIdFilter(paymentId);
  const p = await Payment.findOne({
    ...idFilter,
    userId: uid,
    status: { $in: ['COMPLETED', 'REFUNDED', 'completed', 'PAID', 'paid'] }
  }).lean();
  
  if (!p) throw AppError.notFound('Invoice not found', 'ERR_INVOICE_NOT_FOUND');
  
  const plan = p.planId ? await Plan.findById(p.planId).lean() : null;
  let user = userDoc || (p.userId ? await User.findById(p.userId).lean() : null);
  if (!user && p.meta?.userSnapshot) {
    user = p.meta.userSnapshot;
  } else if (!user) {
    user = { username: userContext.username || '', email: userContext.email || '' };
  }

  const settings = await getSettings();
  const pdfBuffer = await generateInvoicePdfBuffer(p, plan, user, settings, frontendHost, protocol);
  
  return { pdfBuffer, paymentId: p.publicId };
}

module.exports = {
  getUserPayments,
  getInvoicePdf
};
