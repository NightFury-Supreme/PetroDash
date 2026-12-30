const passport = require('passport');
const DiscordStrategy = require('passport-discord').Strategy;
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const User = require('../../models/User');
const { getSettings } = require('../../lib/settings');
const { sendMailTemplate } = require('../../lib/mail');
const { hashString } = require('../../utils/security');
const AppError = require('../../utils/AppError');
const UserCreationService = require('../../services/userCreation');
const { writeAudit } = require('../../middleware/audit');
const { logUserActivity } = require('../../middleware/userActivity');
const { linkOAuthProfile } = require('./auth.oauth.link');
const { generateUniqueUsername } = require('./auth.helpers');

let lastConfigSignature = null;
let reconfigureInFlight = null;

function cleanRef(rawRef) {
  if (typeof rawRef !== 'string') return undefined;
  const clean = rawRef.trim().toUpperCase().replace(/[^A-Z0-9-_]/g, '').slice(0, 32);
  return clean || undefined;
}

function buildConfigSignature(settings) {
  const d = settings?.auth?.discord || {};
  const g = settings?.auth?.google || {};
  return hashString(
    JSON.stringify({
      d: [Boolean(d.enabled), d.clientId || '', d.clientSecret || ''],
      g: [Boolean(g.enabled), g.clientId || '', g.clientSecret || ''],
      fe: (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, ''),
    })
  );
}

function sendAccountCreatedMail(req, user) {
  sendMailTemplate({
    to: user.email,
    templateKey: 'accountCreated',
    data: { username: user.username, email: user.email },
  }).catch((err) => {
    writeAudit(req, 'auth.email.send_failed', 'auth', user.publicId, {
      template: 'accountCreated',
      error: err.message,
    }).catch((audErr) => {
      process.stderr.write(`[OAuth] mail audit failed: ${audErr.message}\n`);
    });
  });
}

async function handleDiscordVerify(req, accessToken, _refreshToken, profile, done) {
  try {
    req.oauthAccessToken = accessToken;
    req.oauthEmailVerified = profile.verified === true;
    const ref = cleanRef(req.oauthStateData?.ref);

    if (req.oauthStateData?.mode === 'link') {
      return await linkOAuthProfile(
        req,
        'discord',
        profile.id,
        {
          id: String(profile.id),
          username: profile.username,
          discriminator: profile.discriminator,
          avatar: profile.avatar,
        },
        'ERR_DISCORD_ALREADY_LINKED',
        done
      );
    }

    let user = await User.findOne({ 'oauthProviders.discord.id': { $eq: String(profile.id) } });
    if (user) {
      if (user.oauthProviders?.discord) {
        user.oauthProviders.discord.avatar = profile.avatar;
        user.oauthProviders.discord.username = profile.username;
        user.oauthProviders.discord.discriminator = profile.discriminator;
        await user.save();
      }
      return done(null, user);
    }

    const rawEmail = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : '';
    if (!rawEmail || profile.verified !== true) {
      return done(AppError.forbidden('Verified email is required from Discord', 'ERR_OAUTH_EMAIL_UNVERIFIED'), null);
    }

    const existingEmailUser = await User.findOne({ email: { $eq: rawEmail } }).select('_id publicId').lean();
    if (existingEmailUser) {
      return done(AppError.conflict('Account with this email already exists. Sign in with your existing method.', 'ERR_OAUTH_EMAIL_EXISTS'), null);
    }

    const rawUsername = profile.username + (profile.discriminator && profile.discriminator !== '0' ? `#${profile.discriminator}` : '');
    const username = await generateUniqueUsername(rawUsername);
    const [firstName, ...lastNameParts] = (profile.global_name || profile.username || 'User').split(' ');
    const lastName = lastNameParts.join(' ') || firstName;

    user = await UserCreationService.createUser({
      email: rawEmail,
      username,
      firstName,
      lastName,
      ref,
      oauthProviders: {
        discord: {
          id: profile.id,
          username: profile.username,
          discriminator: profile.discriminator,
          avatar: profile.avatar,
        },
      },
    });

    await UserCreationService.grantReferralRewards(user);
    sendAccountCreatedMail(req, user);
    await writeAudit(req, 'auth.register.success', 'auth', user.publicId, {
      registrationMethod: 'discord',
      email: user.email,
      username: user.username,
      userId: user.publicId,
      referralCode: ref || null,
      audience: 'both',
    });
    await logUserActivity(req, 'auth.register.success', { registrationMethod: 'discord' }, user.publicId);
    return done(null, user);
  } catch (error) {
    return done(error, null);
  }
}

async function handleGoogleVerify(req, _accessToken, _refreshToken, profile, done) {
  try {
    const emailEntry = Array.isArray(profile.emails) ? profile.emails[0] : null;
    const rawEmail = typeof emailEntry?.value === 'string' ? emailEntry.value.trim().toLowerCase() : '';
    const isVerified = emailEntry?.verified === true || profile._json?.email_verified === true;
    req.oauthEmailVerified = isVerified;
    const ref = cleanRef(req.oauthStateData?.ref);

    if (req.oauthStateData?.mode === 'link') {
      return await linkOAuthProfile(
        req,
        'google',
        profile.id,
        {
          id: String(profile.id),
          name: profile.displayName,
          email: rawEmail,
          picture: profile.photos?.[0]?.value,
        },
        'ERR_GOOGLE_ALREADY_LINKED',
        done
      );
    }

    let user = await User.findOne({ 'oauthProviders.google.id': { $eq: String(profile.id) } });
    if (user) {
      if (user.oauthProviders?.google) {
        user.oauthProviders.google.picture = profile.photos?.[0]?.value;
        user.oauthProviders.google.name = profile.displayName;
        await user.save();
      }
      return done(null, user);
    }

    if (!rawEmail || !isVerified) {
      return done(AppError.forbidden('Verified email is required from Google', 'ERR_OAUTH_EMAIL_UNVERIFIED'), null);
    }

    const existingEmailUser = await User.findOne({ email: { $eq: rawEmail } }).select('_id publicId').lean();
    if (existingEmailUser) {
      return done(AppError.conflict('Account with this email already exists. Sign in with your existing method.', 'ERR_OAUTH_EMAIL_EXISTS'), null);
    }

    const displayName = profile.displayName || rawEmail.split('@')[0] || 'User';
    const [firstName, ...lastNameParts] = displayName.split(' ');
    const lastName = lastNameParts.join(' ') || firstName;
    const username = await generateUniqueUsername(rawEmail.split('@')[0]);

    user = await UserCreationService.createUser({
      email: rawEmail,
      username,
      firstName,
      lastName,
      ref,
      oauthProviders: {
        google: {
          id: profile.id,
          name: displayName,
          email: rawEmail,
          picture: profile.photos?.[0]?.value,
        },
      },
    });

    await UserCreationService.grantReferralRewards(user);
    sendAccountCreatedMail(req, user);
    await writeAudit(req, 'auth.register.success', 'auth', user.publicId, {
      registrationMethod: 'google',
      email: user.email,
      username: user.username,
      userId: user.publicId,
      referralCode: ref || null,
      audience: 'both',
    });
    await logUserActivity(req, 'auth.register.success', { registrationMethod: 'google' }, user.publicId);
    return done(null, user);
  } catch (error) {
    return done(error, null);
  }
}

async function applyPassportConfiguration(force = false) {
  const settings = await getSettings();
  if (!settings) return;
  const sig = buildConfigSignature(settings);
  if (!force && sig === lastConfigSignature) return;

  const frontendBase = (process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  if (settings.auth?.discord?.enabled && settings.auth.discord.clientId && settings.auth.discord.clientSecret) {
    const discordRedirectUri = `${frontendBase}/api/oauth/discord/callback`;
    passport.use(
      'discord',
      new DiscordStrategy(
        {
          clientID: settings.auth.discord.clientId,
          clientSecret: settings.auth.discord.clientSecret,
          callbackURL: discordRedirectUri,
          scope: ['identify', 'email', 'guilds.join'],
          passReqToCallback: true,
        },
        handleDiscordVerify
      )
    );
  } else {
    passport.unuse('discord');
  }

  if (settings.auth?.google?.enabled && settings.auth.google.clientId && settings.auth.google.clientSecret) {
    const googleRedirectUri = `${frontendBase}/api/oauth/google/callback`;
    passport.use(
      'google',
      new GoogleStrategy(
        {
          clientID: settings.auth.google.clientId,
          clientSecret: settings.auth.google.clientSecret,
          callbackURL: googleRedirectUri,
          passReqToCallback: true,
        },
        handleGoogleVerify
      )
    );
  } else {
    passport.unuse('google');
  }

  lastConfigSignature = sig;
}

async function ensureStrategiesConfigured(force = false) {
  while (reconfigureInFlight) {
    if (!force) return reconfigureInFlight;
    await reconfigureInFlight.catch((err) => {
      process.stderr.write(`[OAuth] prior strategy configuration failed: ${err?.message || err}\n`);
    });
  }
  const current = applyPassportConfiguration(force)
    .catch((err) => {
      process.stderr.write(`[OAuth] strategy configuration failed: ${err.message}\n`);
      throw err;
    })
    .finally(() => {
      if (reconfigureInFlight === current) {
        reconfigureInFlight = null;
      }
    });
  reconfigureInFlight = current;
  return current;
}

async function reconfigureStrategies() {
  return ensureStrategiesConfigured(true);
}

module.exports = {
  configurePassport: () => ensureStrategiesConfigured(false),
  reconfigureStrategies,
};
