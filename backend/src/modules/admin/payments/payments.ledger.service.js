const Payment = require('../../../models/Payment');
const User = require('../../../models/User');
const { getCache, setCache } = require('../../../lib/redis');
const { formatPublicEntity } = require('../../../utils/publicId');
const { escapeRegex } = require('../../../utils/safeFields');

async function getLedger({ status, provider, userId, search, sort, page = '1', limit = '10' }, { isAdmin = true, scopedUserId = null } = {}) {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

  const q = {};
  if (status) q.status = { $eq: String(status).toUpperCase() };
  if (provider) q.provider = { $eq: String(provider).toLowerCase() };

  const searchTerm = scopedUserId ? search : (search || userId);
  if (scopedUserId) {
    q.userId = scopedUserId;
  }
  if (searchTerm) {
    const searchRegex = new RegExp(escapeRegex(searchTerm), 'i');
    const orConditions = [
      { providerOrderId: searchRegex },
      { publicId: searchTerm },
    ];
    if (!scopedUserId) {
      const matchedUsers = await User.find(
        { $or: [{ username: searchRegex }, { email: searchRegex }, { publicId: searchTerm }] },
        { _id: 1 }
      ).limit(500).lean();
      const matchedUserIds = matchedUsers.map((u) => u._id);
      orConditions.push(
        { 'meta.userSnapshot.username': searchRegex },
        { 'meta.userSnapshot.email': searchRegex },
        { 'meta.userSnapshot.publicId': searchTerm }
      );
      if (matchedUserIds.length > 0) orConditions.push({ userId: { $in: matchedUserIds } });
    }
    q.$or = orConditions;
  }

  let sortObj = { createdAt: -1 };
  if (sort === 'createdAt') sortObj = { createdAt: 1 };
  else if (sort === 'amount') sortObj = { amount: 1 };
  else if (sort === '-amount') sortObj = { amount: -1 };

  const keyPart = (v) => encodeURIComponent(String(v || ''));
  const cacheKey = `admin:ledger:${isAdmin ? 'admin' : 'staff'}:${scopedUserId ? String(scopedUserId) : 'all'}:${keyPart(status)}:${keyPart(provider)}:${keyPart(searchTerm)}:${keyPart(sort)}:${pageNum}:${limitNum}`;
  const cached = await getCache(cacheKey);
  if (cached) return cached;

  const total = await Payment.countDocuments(q);
  const list = await Payment.find(q)
    .sort(sortObj)
    .skip((pageNum - 1) * limitNum)
    .limit(limitNum)
    .populate('userId', 'username email profilePicture oauthProviders publicId')
    .populate('planId', 'name publicId')
    .lean();

  const formattedPayments = list.map((p) => {
    const clean = formatPublicEntity(p, 'payment');
    if (p.userId && typeof p.userId === 'object') {
      clean.userId = formatPublicEntity(p.userId, 'user');
    } else if (p.meta?.userSnapshot) {
      clean.userId = {
        id: p.meta.userSnapshot.publicId || '',
        username: p.meta.userSnapshot.username || 'Deleted User',
        email: p.meta.userSnapshot.email || '',
        firstName: p.meta.userSnapshot.firstName || '',
        lastName: p.meta.userSnapshot.lastName || '',
        isDeleted: true,
      };
    } else {
      clean.userId = null;
    }
    if (p.planId && typeof p.planId === 'object') {
      clean.planId = formatPublicEntity(p.planId, 'plan');
    }
    if (!isAdmin) {
      delete clean.providerCaptureId;
      delete clean.meta;
    }
    return clean;
  });

  const result = {
    payments: formattedPayments,
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum),
  };

  await setCache(cacheKey, result, 30);
  return result;
}

module.exports = { getLedger };
