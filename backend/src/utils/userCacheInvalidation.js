const { deleteCache } = require('../lib/redis');
const { bumpCacheVersion, bumpCacheVersions } = require('./cacheVersion');

async function invalidateReferralCaches(userId) {
  if (!userId) return;
  const sId = String(userId);
  await bumpCacheVersion(`referrals:${sId}`);
}

async function invalidateUserPaymentsCaches(userId) {
  if (!userId) return;
  const sId = String(userId);
  await bumpCacheVersion(`payments:mine:${sId}`);
}

async function invalidateUserCaches(userId) {
  if (!userId) return;
  const sId = String(userId);
  await Promise.allSettled([
    deleteCache(`user:${sId}:profile`),
    deleteCache(`user:${sId}:plans`),
    deleteCache(`user:${sId}:sessions`),
    deleteCache(`user:${sId}:panel`),
    deleteCache(`user:auth:${sId}`),
    deleteCache(`admin:user:${sId}:sessions`),
    bumpCacheVersions([
      `user:activity:${sId}`,
      `user:billing:${sId}`,
      `admin:users:detail:${sId}`,
      `admin:users:activity:${sId}`,
      `referrals:${sId}`,
      `payments:mine:${sId}`,
    ]),
  ]);
}

async function invalidateAdminUserListCaches() {
  await bumpCacheVersion('admin:users:list');
}

module.exports = {
  invalidateUserCaches,
  invalidateAdminUserListCaches,
  invalidateReferralCaches,
  invalidateUserPaymentsCaches,
};
