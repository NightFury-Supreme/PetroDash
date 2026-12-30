const crypto = require('crypto');
const passport = require('passport');
const User = require('../../models/User');
const { getSettings } = require('../../lib/settings');
const { setCache, consumeCacheKey, deleteCache, acquireLock, releaseLock } = require('../../lib/redis');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const { extractUserId } = require('../../utils/controllerHelpers');
const { buildIdFilter } = require('../../utils/publicId');
const { writeAudit } = require('../../middleware/audit');
const { logUserActivity } = require('../../middleware/userActivity');
const { safeSendEmail, buildActionUrl } = require('../../lib/emailNotifications');
const AppError = require('../../utils/AppError');
const oauthService = require('./auth.oauth.service');

const LINK_TICKET_TTL_SECONDS = 60;
const STATE_TTL_SECONDS = 600;
const VALID_PROVIDERS = new Set(['discord', 'google']);

function parseProvider(raw) {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!VALID_PROVIDERS.has(value)) {
    throw AppError.badRequest('Unsupported OAuth provider', 'ERR_OAUTH_PROVIDER_INVALID');
  }
  return value;
}

function getProviderConfig(settings, provider) {
  const cfg = settings?.auth?.[provider] || {};
  return Boolean(cfg.enabled && cfg.clientId && cfg.clientSecret);
}

function formatPublicOAuthProviders(raw = {}) {
  const out = {};
  if (raw?.discord?.id) {
    out.discord = {
      id: raw.discord.id,
      username: raw.discord.username,
      discriminator: raw.discord.discriminator,
      avatar: raw.discord.avatar,
    };
  }
  if (raw?.google?.id) {
    out.google = {
      id: raw.google.id,
      name: raw.google.name,
      email: raw.google.email,
      picture: raw.google.picture,
    };
  }
  return out;
}

async function createLinkTicket(req, res, next) {
  try {
    const provider = parseProvider(req.params.provider);
    const userId = extractUserId(req);
    if (!userId) throw AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED');

    const settings = await getSettings();
    if (!getProviderConfig(settings, provider)) {
      const code = provider === 'discord' ? 'ERR_EARN_DISCORD_OAUTH_DISABLED' : 'ERR_GOOGLE_OAUTH_DISABLED';
      throw AppError.badRequest(`${provider} OAuth is not enabled`, code);
    }

    const fallback = provider === 'discord' ? '/earn' : '/profile?tab=linked';
    const safeRedirect = oauthService.sanitizeOAuthRedirect(req.body?.redirect || fallback);
    const ticket = crypto.randomBytes(32).toString('base64url');
    await setCache(
      `oauth:link_ticket:${ticket}`,
      { provider, linkUserId: userId, redirect: safeRedirect },
      LINK_TICKET_TTL_SECONDS
    );
    return res.json({ url: `/api/oauth/${provider}/link/start?ticket=${encodeURIComponent(ticket)}` });
  } catch (err) {
    return next(err);
  }
}

function buildRedirectWithParams(frontendBase, path, params = {}) {
  const url = new URL(`${frontendBase}${path.startsWith('/') ? path : `/${path}`}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  return url.toString();
}

async function linkOAuthProfile(req, provider, profileId, providerPayload, alreadyLinkedCode, done) {
  const linkUserId = req.oauthStateData.linkUserId;
  const cleanProfileId = String(profileId);
  const providerLockKey = `oauth:link:${provider}:${cleanProfileId}`;
  const userLockKey = `user:mutation:${linkUserId}`;
  const providerToken = await acquireLock(providerLockKey, 5000);
  if (!providerToken) {
    return done(AppError.conflict('OAuth linking already in progress, please retry', 'ERR_CONCURRENT_TRANSACTION'), null);
  }
  let userToken = null;
  try {
    userToken = await acquireLock(userLockKey, 5000);
    if (!userToken) {
      return done(AppError.conflict('Operation in progress, please retry', 'ERR_CONCURRENT_TRANSACTION'), null);
    }
    const targetUser = await User.findOne(buildIdFilter(linkUserId));
    if (!targetUser) {
      return done(AppError.unauthorized('User not found', 'ERR_USER_NOT_FOUND'), null);
    }
    const ban = targetUser.ban || {};
    if (Boolean(ban.isBanned) && (!ban.until || new Date(ban.until) > new Date())) {
      return done(AppError.forbidden('Account banned', 'ERR_ACCOUNT_BANNED'), null);
    }
    const idField = `oauthProviders.${provider}.id`;
    const existingOwner = await User.findOne({ [idField]: { $eq: cleanProfileId } })
      .select('_id publicId')
      .lean();
    if (existingOwner && String(existingOwner._id) !== String(targetUser._id)) {
      return done(AppError.conflict(`${provider} account is already linked to another user`, alreadyLinkedCode), null);
    }
    targetUser.oauthProviders = targetUser.oauthProviders || {};
    targetUser.oauthProviders[provider] = providerPayload;
    targetUser.markModified(`oauthProviders.${provider}`);
    try {
      await targetUser.save();
    } catch (saveErr) {
      if (saveErr?.code === 11000) {
        return done(AppError.conflict(`${provider} account is already linked to another user`, alreadyLinkedCode), null);
      }
      throw saveErr;
    }
    req.linkedProviderId = cleanProfileId;
    return done(null, targetUser);
  } finally {
    if (userToken) await releaseLock(userLockKey, userToken);
    await releaseLock(providerLockKey, providerToken);
  }
}

async function startLink(req, res, next, { getFrontendBase, setStateCookie }) {
  const frontendBase = getFrontendBase();
  let provider = 'discord';
  let defaultRedirect = '/earn';
  try {
    provider = parseProvider(req.params.provider);
    defaultRedirect = provider === 'discord' ? '/earn' : '/profile?tab=linked';
    const ticket = typeof req.query.ticket === 'string' ? req.query.ticket : '';
    if (!ticket) return res.redirect(buildRedirectWithParams(frontendBase, defaultRedirect, { error: 'oauth_state_invalid' }));

    const stored = await consumeCacheKey(`oauth:link_ticket:${ticket}`);
    if (!stored || !stored.linkUserId || stored.provider !== provider) {
      return res.redirect(buildRedirectWithParams(frontendBase, defaultRedirect, { error: 'oauth_state_invalid' }));
    }

    const safeRedirect = oauthService.sanitizeOAuthRedirect(stored.redirect || defaultRedirect);
    await oauthService.configurePassport();
    const nonce = crypto.randomBytes(32).toString('base64url');
    await setCache(
      `oauth:state:${nonce}`,
      { provider, mode: 'link', linkUserId: stored.linkUserId, redirect: safeRedirect },
      STATE_TTL_SECONDS
    );
    setStateCookie(req, res, nonce);
    const extra = provider === 'google' ? { scope: ['profile', 'email'] } : {};
    return passport.authenticate(provider, { session: false, state: nonce, ...extra })(req, res, next);
  } catch (err) {
    process.stderr.write(`[OAuth] startLink(${provider}) failed: ${err.message}\n`);
    return res.redirect(buildRedirectWithParams(frontendBase, defaultRedirect, { error: 'oauth_failed' }));
  }
}

async function completeLink(provider, req, res, frontendBase) {
  const user = req.user;
  const fallback = provider === 'discord' ? '/earn' : '/profile?tab=linked';
  const safeRedirect = oauthService.sanitizeOAuthRedirect(req.oauthStateData?.redirect || fallback);
  req.user = { publicId: user.publicId, role: user.role, username: user.username };

  const tasks = [invalidateUserCaches(user.publicId)];
  if (provider === 'discord') {
    tasks.push(deleteCache(`earn:status:${user.publicId}`), deleteCache(`earn:status:${user._id}`));
  }
  await Promise.all(tasks);

  const providerId = req.linkedProviderId || user.oauthProviders?.[provider]?.id || null;
  const meta = {
    provider,
    [`${provider}Id`]: providerId,
    userId: user.publicId,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
  };
  await writeAudit(req, `auth.oauth.${provider}.link`, 'auth', user.publicId, meta);
  await logUserActivity(req, `auth.${provider}.linked`, { provider, [`${provider}Id`]: providerId }, user.publicId);
  if (user.email) {
    const provData = user.oauthProviders?.[provider] || {};
    const accountLabel = provider === 'discord'
      ? (provData.username || String(providerId || 'Discord'))
      : (provData.email || provData.name || String(providerId || 'Google'));
    await safeSendEmail('oauthLinked', user.email, {
      provider: provider === 'discord' ? 'Discord' : 'Google',
      accountLabel,
      actionUrl: buildActionUrl('/profile?tab=linked'),
    });
  }

  const targetUrl = new URL(`${frontendBase}${safeRedirect}`);
  targetUrl.searchParams.set('linked', provider);
  if (provider === 'discord') targetUrl.searchParams.set('discordLinked', '1');
  return res.redirect(targetUrl.toString());
}

async function unlinkProvider(req, res, next) {
  try {
    const provider = parseProvider(req.params.provider);
    const userId = extractUserId(req);
    if (!userId) throw AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED');

    const lockToken = await acquireLock(`user:mutation:${userId}`, 5000);
    if (!lockToken) {
      throw AppError.conflict('Operation in progress, please retry', 'ERR_CONCURRENT_TRANSACTION');
    }

    try {
      const user = await User.findOne(buildIdFilter(userId)).select('+passwordHash');
      if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

      if (!user.oauthProviders?.[provider]?.id) {
        throw AppError.badRequest('Provider account is not linked', 'ERR_OAUTH_NOT_LINKED');
      }

      const otherProvider = provider === 'discord' ? 'google' : 'discord';
      const hasOtherProvider = Boolean(user.oauthProviders?.[otherProvider]?.id);
      const hasPassword = Boolean(user.passwordHash);
      if (!hasPassword && !hasOtherProvider) {
        throw AppError.badRequest(
          'Cannot unlink your only sign-in method. Set a password or link another account first.',
          'ERR_OAUTH_LAST_LOGIN_METHOD'
        );
      }

      const removedId = String(user.oauthProviders[provider].id);
      await User.updateOne({ _id: user._id }, { $unset: { [`oauthProviders.${provider}`]: 1 } });

      const tasks = [invalidateUserCaches(user.publicId)];
      if (provider === 'discord') {
        tasks.push(deleteCache(`earn:status:${user.publicId}`), deleteCache(`earn:status:${user._id}`));
      }
      await Promise.all(tasks);

      const updated = await User.findById(user._id).select('oauthProviders').lean();
      const oauthProviders = formatPublicOAuthProviders(updated?.oauthProviders || {});
      const loginMethod = hasPassword
        ? 'email'
        : oauthProviders.discord?.id
        ? 'discord'
        : oauthProviders.google?.id
        ? 'google'
        : 'email';

      await writeAudit(req, `auth.oauth.${provider}.unlink`, 'auth', user.publicId, {
        provider,
        [`${provider}Id`]: removedId,
        userId: user.publicId,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
      });
      await logUserActivity(req, `auth.${provider}.unlinked`, { provider }, user.publicId);
      if (user.email) {
        await safeSendEmail('oauthUnlinked', user.email, {
          provider: provider === 'discord' ? 'Discord' : 'Google',
          actionUrl: buildActionUrl('/profile?tab=linked'),
        });
      }

      return res.json({ ok: true, provider, oauthProviders, hasPassword, loginMethod });
    } finally {
      await releaseLock(`user:mutation:${userId}`, lockToken);
    }
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  VALID_PROVIDERS,
  parseProvider,
  formatPublicOAuthProviders,
  createLinkTicket,
  startLink,
  completeLink,
  unlinkProvider,
  linkOAuthProfile,
};
