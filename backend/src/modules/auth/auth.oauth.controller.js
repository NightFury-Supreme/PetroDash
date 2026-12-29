const crypto = require('crypto');
const passport = require('passport');
const { setCache, consumeCacheKey } = require('../../lib/redis');
const { constantTimeCompare } = require('../../utils/security');
const { setPrivateNoCache } = require('../../utils/controllerHelpers');
const { writeAudit } = require('../../middleware/audit');
const { logUserActivity } = require('../../middleware/userActivity');
const AppError = require('../../utils/AppError');
const oauthService = require('./auth.oauth.service');
const oauthLink = require('./auth.oauth.link');
const { oauthExchangeSchema } = require('./auth.schema');

const STATE_TTL_SECONDS = 600;
const EXCHANGE_CODE_TTL_SECONDS = 60;
const STATE_COOKIE_NAME = 'oauth_state';

function getFrontendBase() {
  if (!process.env.FRONTEND_URL) {
    throw new Error('FRONTEND_URL environment variable is required');
  }
  return process.env.FRONTEND_URL.replace(/\/+$/, '');
}

function isSecureRequest(req) {
  const fe = process.env.FRONTEND_URL || '';
  return req.secure || req.headers['x-forwarded-proto'] === 'https' || fe.startsWith('https://');
}

function buildRedirectUrl(frontendBase, path, params = {}) {
  const url = new URL(`${frontendBase}${path.startsWith('/') ? path : `/${path}`}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  return url.toString();
}

function parseCookies(header) {
  const out = {};
  if (!header || typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function setStateCookie(req, res, nonce) {
  const parts = [
    `${STATE_COOKIE_NAME}=${encodeURIComponent(nonce)}`,
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${STATE_TTL_SECONDS}`,
    'Path=/api/oauth',
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearStateCookie(req, res) {
  const parts = [
    `${STATE_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    'Path=/api/oauth',
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function initiateProvider(provider, req, res, next, extraOptions = {}) {
  try {
    await writeAudit(req, `auth.oauth.${provider}.initiated`, 'auth', null, {
      provider,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
    });
    await oauthService.configurePassport();
    const nonce = crypto.randomBytes(32).toString('base64url');
    const safeRedirect = oauthService.sanitizeOAuthRedirect(req.query.redirect);
    const ref = typeof req.query.ref === 'string'
      ? req.query.ref.trim().toUpperCase().replace(/[^A-Z0-9-_]/g, '').slice(0, 32)
      : '';
    await setCache(`oauth:state:${nonce}`, { provider, redirect: safeRedirect, ref }, STATE_TTL_SECONDS);
    setStateCookie(req, res, nonce);
    passport.authenticate(provider, { session: false, state: nonce, ...extraOptions })(req, res, next);
  } catch (err) {
    next(err);
  }
}

async function authenticateProvider(provider, req, res, next) {
  const frontendBase = getFrontendBase();
  try {
    const queryState = typeof req.query.state === 'string' ? req.query.state : '';
    const cookies = parseCookies(req.headers.cookie);
    const cookieState = typeof cookies[STATE_COOKIE_NAME] === 'string' ? cookies[STATE_COOKIE_NAME] : '';
    clearStateCookie(req, res);

    if (!queryState || !cookieState || !constantTimeCompare(queryState, cookieState)) {
      return res.redirect(`${frontendBase}/login?error=oauth_state_invalid`);
    }

    const storedState = await consumeCacheKey(`oauth:state:${queryState}`);
    if (!storedState || storedState.provider !== provider) {
      return res.redirect(`${frontendBase}/login?error=oauth_state_invalid`);
    }
    req.oauthStateData = storedState;

    await oauthService.configurePassport();
    return passport.authenticate(provider, { session: false }, (err, user) => {
      const isLink = storedState.mode === 'link';
      const defaultLinkPath = provider === 'discord' ? '/earn' : '/profile?tab=linked';
      const fallbackPath = isLink ? oauthService.sanitizeOAuthRedirect(storedState.redirect || defaultLinkPath) : '/login';
      if (err) {
        const allowedCodes = new Set([
          'ERR_OAUTH_EMAIL_UNVERIFIED',
          'ERR_OAUTH_EMAIL_EXISTS',
          'ERR_DISCORD_ALREADY_LINKED',
          'ERR_GOOGLE_ALREADY_LINKED',
          'ERR_OAUTH_PROVIDER_INVALID',
          'ERR_ACCOUNT_BANNED',
        ]);
        const code = allowedCodes.has(err.code) ? err.code : 'oauth_failed';
        return res.redirect(buildRedirectUrl(frontendBase, fallbackPath, { error: code }));
      }
      if (!user) {
        return res.redirect(buildRedirectUrl(frontendBase, fallbackPath, { error: 'oauth_failed' }));
      }
      req.user = user;
      return next();
    })(req, res, next);
  } catch (err) {
    process.stderr.write(`[OAuth] authenticate ${provider} failed: ${err.message}\n`);
    return res.redirect(`${frontendBase}/login?error=oauth_failed`);
  }
}

async function handleProviderCallback(provider, req, res) {
  const frontendBase = getFrontendBase();
  try {
    if (req.oauthStateData?.mode === 'link') {
      if (!req.user) {
        const defaultFallback = provider === 'discord' ? '/earn' : '/profile?tab=linked';
        const safeRedirect = oauthService.sanitizeOAuthRedirect(req.oauthStateData?.redirect || defaultFallback);
        const target = new URL(`${frontendBase}${safeRedirect}`);
        target.searchParams.set('error', 'oauth_failed');
        return res.redirect(target.toString());
      }
      return oauthLink.completeLink(provider, req, res, frontendBase);
    }

    if (!req.user) {
      await writeAudit(req, `auth.oauth.${provider}.failed`, 'auth', null, {
        provider,
        reason: 'no_user_returned',
        statusCode: 401,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
      });
      await logUserActivity(req, 'auth.login.failed', { reason: 'oauth_failed', provider, statusCode: 401 });
      return res.redirect(`${frontendBase}/login?error=oauth_failed`);
    }

    const result = await oauthService.handleOAuthSuccess(req, provider);
    const redirectPath = oauthService.sanitizeOAuthRedirect(req.oauthStateData?.redirect);
    const exchangeCode = crypto.randomBytes(32).toString('base64url');

    if (result.requires2FA) {
      await setCache(
        `oauth:code:${exchangeCode}`,
        { requires2FA: true, tempToken: result.tempToken, redirect: redirectPath },
        EXCHANGE_CODE_TTL_SECONDS
      );
      const twoFaUrl = new URL(`${frontendBase}/2fa`);
      twoFaUrl.searchParams.set('code', exchangeCode);
      return res.redirect(twoFaUrl.toString());
    }

    const discordJoin = result.joinResult ? (result.joinResult.success ? 'success' : 'failed') : null;
    const discordError = result.joinResult && !result.joinResult.success ? 'discord_join_failed' : null;
    await setCache(
      `oauth:code:${exchangeCode}`,
      {
        requires2FA: false,
        token: result.token,
        redirect: redirectPath,
        discordJoin,
        discordError,
      },
      EXCHANGE_CODE_TTL_SECONDS
    );

    const callbackUrl = new URL(`${frontendBase}/auth/callback`);
    callbackUrl.searchParams.set('code', exchangeCode);
    return res.redirect(callbackUrl.toString());
  } catch (error) {
    if (error && error.code === 'ERR_ACCOUNT_BANNED') {
      return res.redirect(`${frontendBase}/login?error=ERR_ACCOUNT_BANNED`);
    }
    await writeAudit(req, `auth.oauth.${provider}.error`, 'auth', null, {
      provider,
      error: error.message,
      statusCode: typeof error.statusCode === 'number' ? error.statusCode : 500,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
    }).catch((audErr) => {
      process.stderr.write(`[OAuth] error audit failed: ${audErr.message}\n`);
    });
    return res.redirect(`${frontendBase}/login?error=oauth_failed`);
  }
}

exports.initiateDiscord = (req, res, next) => initiateProvider('discord', req, res, next);
exports.authenticateDiscord = (req, res, next) => authenticateProvider('discord', req, res, next);
exports.callbackDiscord = (req, res) => handleProviderCallback('discord', req, res);
exports.createLinkTicket = (req, res, next) => oauthLink.createLinkTicket(req, res, next);
exports.startLink = (req, res, next) => oauthLink.startLink(req, res, next, { getFrontendBase, setStateCookie });
exports.unlinkProvider = (req, res, next) => oauthLink.unlinkProvider(req, res, next);

exports.initiateGoogle = (req, res, next) => initiateProvider('google', req, res, next, { scope: ['profile', 'email'] });
exports.authenticateGoogle = (req, res, next) => authenticateProvider('google', req, res, next);
exports.callbackGoogle = (req, res) => handleProviderCallback('google', req, res);

exports.exchangeCode = async (req, res, next) => {
  try {
    setPrivateNoCache(res);
    const parsed = oauthExchangeSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(AppError.badRequest('Invalid exchange code', 'ERR_INVALID_PAYLOAD', parsed.error.flatten()));
    }
    const payload = await consumeCacheKey(`oauth:code:${parsed.data.code}`);
    if (!payload) {
      return next(AppError.unauthorized('Invalid or expired OAuth exchange code', 'ERR_OAUTH_CODE_INVALID'));
    }
    if (payload.requires2FA) {
      return res.status(200).json({
        requires2FA: true,
        tempToken: payload.tempToken,
        redirect: payload.redirect || '/dashboard',
      });
    }
    return res.status(200).json({
      requires2FA: false,
      token: payload.token,
      redirect: payload.redirect || '/dashboard',
      discordJoin: payload.discordJoin || null,
      discordError: payload.discordError || null,
    });
  } catch (err) {
    return next(err);
  }
};
