const Email = require('../../../models/Email');
const { getOrCreateSettings } = require('./settings.general.service');
const { clearSettingsCache } = require('../../../lib/settings');
const { getOrSetCache, deleteCache, acquireLock, releaseLock } = require('../../../lib/redis');
const { reconfigureStrategies } = require('../../auth');
const { writeAudit } = require('../../../middleware/audit');
const { computeFieldDiffs, maskSensitiveDiffs } = require('../../../utils/safeFields');
const { redactSecretFields, mergePreservingSecrets } = require('../../../lib/secretFields');
const { isSafeUrlOrRelative } = require('../../../lib/zodHelpers');
const AppError = require('../../../utils/AppError');

const SECRET_KEYS = ['secret', 'token', 'pass', 'password'];
const DISCORD_SECRET_FIELDS = ['clientSecret', 'botToken'];
const GOOGLE_SECRET_FIELDS = ['clientSecret'];
const SMTP_SECRET_FIELDS = ['pass'];
const PAYPAL_SECRET_FIELDS = ['clientSecret'];
const RAZORPAY_SECRET_FIELDS = ['keySecret', 'webhookSecret'];

async function getAuthSettings() {
  return getOrSetCache('admin:settings:auth', async () => {
    const settings = await getOrCreateSettings();
    const auth = settings.auth || {};
    const { redirectUri: _dUri, ...discordSafe } = redactSecretFields(auth.discord, DISCORD_SECRET_FIELDS);
    const { redirectUri: _gUri, ...googleSafe } = redactSecretFields(auth.google, GOOGLE_SECRET_FIELDS);
    return {
      auth: {
        emailLogin: auth.emailLogin ?? true,
        emailVerification: auth.emailVerification ?? false,
        discord: discordSafe,
        google: googleSafe,
      },
    };
  }, 30);
}

async function updateAuthSettings(data, req) {
  const lockKey = 'admin:settings:lock';
  const lockToken = await acquireLock(lockKey, 3000);
  if (!lockToken) throw AppError.conflict('ERR_OPERATION_IN_PROGRESS');

  try {
    const payload = data.auth || data;
    const settings = await getOrCreateSettings();
    const orig = settings.auth?.toObject ? settings.auth.toObject() : (settings.auth || {});
    settings.auth = settings.auth || {};

    if (payload.emailLogin !== undefined) settings.auth.emailLogin = payload.emailLogin;
    if (payload.emailVerification !== undefined) settings.auth.emailVerification = payload.emailVerification;
    if (payload.discord) {
      const nextDiscord = mergePreservingSecrets(orig.discord, payload.discord, DISCORD_SECRET_FIELDS);
      delete nextDiscord.redirectUri;
      settings.auth.discord = nextDiscord;
    }
    if (payload.google) {
      const nextGoogle = mergePreservingSecrets(orig.google, payload.google, GOOGLE_SECRET_FIELDS);
      delete nextGoogle.redirectUri;
      settings.auth.google = nextGoogle;
    }

    await settings.save();
    await clearSettingsCache();
    await Promise.allSettled([
      deleteCache('admin:settings:auth'),
      deleteCache('admin:settings'),
      deleteCache('auth:config'),
      deleteCache('api:config'),
    ]);

    try {
      await reconfigureStrategies();
    } catch (reconfigErr) {
      process.stderr.write(`[settings.integrations] reconfigureStrategies failed: ${reconfigErr?.message || reconfigErr}\n`);
    }

    const nextAuth = settings.auth?.toObject ? settings.auth.toObject() : settings.auth;
    const changes = maskSensitiveDiffs(computeFieldDiffs(payload, orig, nextAuth), SECRET_KEYS);
    await writeAudit(req, 'admin.settings.update.auth', 'settings', 'auth', { changes });
    return getAuthSettings();
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

async function getEmailSettings() {
  return getOrSetCache('admin:settings:email', async () => {
    const emailSettings = await Email.getOrCreate();
    const safeSmtp = redactSecretFields(emailSettings.smtp, SMTP_SECRET_FIELDS);
    const { EMAIL_NOTIFICATION_DEFAULTS } = require('../../../lib/emailNotifications');
    const notifications = { ...EMAIL_NOTIFICATION_DEFAULTS, ...(emailSettings.notifications || {}) };
    return { smtp: safeSmtp, notifications };
  }, 30);
}

async function updateEmailSettings(data, req) {
  const lockKey = 'admin:settings:lock';
  const lockToken = await acquireLock(lockKey, 3000);
  if (!lockToken) throw AppError.conflict('ERR_OPERATION_IN_PROGRESS');

  try {
    const hasSmtp = Boolean(data.smtp || data.payments?.smtp || ['enabled', 'host', 'port', 'secure', 'user', 'pass', 'fromEmail'].some((k) => k in data));
    const smtpData = data.smtp || data.payments?.smtp || (hasSmtp ? data : null);
    let emailSettings = await Email.findOne({});
    if (!emailSettings) emailSettings = await Email.create({});
    const origSmtp = emailSettings.smtp?.toObject ? emailSettings.smtp.toObject() : (emailSettings.smtp || {});
    const { EMAIL_NOTIFICATION_DEFAULTS } = require('../../../lib/emailNotifications');
    const origNotif = { ...EMAIL_NOTIFICATION_DEFAULTS, ...(emailSettings.notifications?.toObject ? emailSettings.notifications.toObject() : (emailSettings.notifications || {})) };

    if (smtpData) {
      emailSettings.smtp = mergePreservingSecrets(origSmtp, smtpData, SMTP_SECRET_FIELDS);
    }
    if (data.notifications && typeof data.notifications === 'object') {
      emailSettings.notifications = { ...origNotif, ...data.notifications };
    }
    await emailSettings.save();

    await Promise.allSettled([
      deleteCache('admin:settings:email'),
      deleteCache('admin:settings'),
      deleteCache('email:settings'),
      deleteCache('api:email:settings'),
    ]);

    const nextSmtp = emailSettings.smtp?.toObject ? emailSettings.smtp.toObject() : emailSettings.smtp;
    const smtpChanges = smtpData ? maskSensitiveDiffs(computeFieldDiffs(smtpData, origSmtp, nextSmtp), SECRET_KEYS) : {};
    const nextNotif = { ...EMAIL_NOTIFICATION_DEFAULTS, ...(emailSettings.notifications?.toObject ? emailSettings.notifications.toObject() : (emailSettings.notifications || {})) };
    const notifChanges = data.notifications ? computeFieldDiffs(data.notifications, origNotif, nextNotif) : {};
    await writeAudit(req, 'admin.settings.update.email', 'settings', 'email', {
      changes: { ...smtpChanges, ...(Object.keys(notifChanges).length > 0 ? { notifications: notifChanges } : {}) },
    });
    return getEmailSettings();
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

async function getAdSenseSettings() {
  return getOrSetCache('admin:settings:adsense', async () => {
    const settings = await getOrCreateSettings();
    return {
      adsense: settings.adsense || { enabled: false, publisherId: '', adSlots: {}, adTypes: {} },
    };
  }, 30);
}

async function updateAdSenseSettings(data, req) {
  const lockKey = 'admin:settings:lock';
  const lockToken = await acquireLock(lockKey, 3000);
  if (!lockToken) throw AppError.conflict('ERR_OPERATION_IN_PROGRESS');

  try {
    const adsenseData = data.adsense || data;
    const settings = await getOrCreateSettings();
    const orig = settings.adsense?.toObject ? settings.adsense.toObject() : (settings.adsense || {});
    settings.adsense = {
      ...orig,
      ...adsenseData,
      adSlots: { ...(orig.adSlots || {}), ...(adsenseData.adSlots || {}) },
      adTypes: { ...(orig.adTypes || {}), ...(adsenseData.adTypes || {}) },
    };
    await settings.save();

    await clearSettingsCache();
    await Promise.allSettled([
      deleteCache('admin:settings:adsense'),
      deleteCache('admin:settings'),
      deleteCache('api:ads'),
      deleteCache('api:config'),
    ]);

    const nextAdsense = settings.adsense?.toObject ? settings.adsense.toObject() : settings.adsense;
    const changes = computeFieldDiffs(adsenseData, orig, nextAdsense);
    await writeAudit(req, 'admin.settings.update.adsense', 'settings', 'adsense', { changes });
    return getAdSenseSettings();
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

async function getPayPalSettings() {
  return getOrSetCache('admin:settings:paypal', async () => {
    const settings = await getOrCreateSettings();
    const safePaypal = redactSecretFields(settings.payments?.paypal, PAYPAL_SECRET_FIELDS);
    return { paypal: safePaypal };
  }, 30);
}

async function updatePayPalSettings(data, req) {
  const lockKey = 'admin:settings:lock';
  const lockToken = await acquireLock(lockKey, 3000);
  if (!lockToken) throw AppError.conflict('ERR_OPERATION_IN_PROGRESS');

  try {
    const paypalData = data.paypal || data.payments?.paypal || data;
    if (paypalData.returnUrl && !isSafeUrlOrRelative(paypalData.returnUrl)) {
      throw AppError.badRequest('Invalid return URL format', 'ERR_INVALID_RETURN_URL');
    }
    if (paypalData.cancelUrl && !isSafeUrlOrRelative(paypalData.cancelUrl)) {
      throw AppError.badRequest('Invalid cancel URL format', 'ERR_INVALID_CANCEL_URL');
    }

    const settings = await getOrCreateSettings();
    settings.payments = settings.payments || {};
    const origPaypal = settings.payments.paypal?.toObject ? settings.payments.paypal.toObject() : (settings.payments.paypal || {});
    settings.payments.paypal = mergePreservingSecrets(origPaypal, paypalData, PAYPAL_SECRET_FIELDS);
    await settings.save();

    await clearSettingsCache();
    await Promise.allSettled([
      deleteCache('admin:settings:paypal'),
      deleteCache('admin:settings'),
      deleteCache('api:config'),
    ]);

    const nextPaypal = settings.payments.paypal?.toObject ? settings.payments.paypal.toObject() : settings.payments.paypal;
    const changes = maskSensitiveDiffs(computeFieldDiffs(paypalData, origPaypal, nextPaypal), SECRET_KEYS);
    await writeAudit(req, 'admin.settings.update.paypal', 'settings', 'paypal', { changes });
    return getPayPalSettings();
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

async function getRazorpaySettings() {
  return getOrSetCache('admin:settings:razorpay', async () => {
    const settings = await getOrCreateSettings();
    const razorpay = settings.payments?.razorpay || {};
    const safeRazorpay = {
      ...redactSecretFields(razorpay, RAZORPAY_SECRET_FIELDS),
      sandbox: Boolean(razorpay.sandbox),
    };
    return { razorpay: safeRazorpay };
  }, 30);
}

async function updateRazorpaySettings(data, req) {
  const lockKey = 'admin:settings:lock';
  const lockToken = await acquireLock(lockKey, 3000);
  if (!lockToken) throw AppError.conflict('ERR_OPERATION_IN_PROGRESS');

  try {
    const razorpayData = data.razorpay || data.payments?.razorpay || data;
    const settings = await getOrCreateSettings();
    settings.payments = settings.payments || {};
    const origRazorpay = settings.payments.razorpay?.toObject ? settings.payments.razorpay.toObject() : (settings.payments.razorpay || {});
    settings.payments.razorpay = mergePreservingSecrets(origRazorpay, razorpayData, RAZORPAY_SECRET_FIELDS);
    await settings.save();

    await clearSettingsCache();
    await Promise.allSettled([
      deleteCache('admin:settings:razorpay'),
      deleteCache('admin:settings'),
      deleteCache('api:config'),
    ]);

    const nextRazorpay = settings.payments.razorpay?.toObject ? settings.payments.razorpay.toObject() : settings.payments.razorpay;
    const changes = maskSensitiveDiffs(computeFieldDiffs(razorpayData, origRazorpay, nextRazorpay), SECRET_KEYS);
    await writeAudit(req, 'admin.settings.update.razorpay', 'settings', 'razorpay', { changes });
    return getRazorpaySettings();
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

module.exports = {
  getAuthSettings,
  updateAuthSettings,
  getEmailSettings,
  updateEmailSettings,
  getAdSenseSettings,
  updateAdSenseSettings,
  getPayPalSettings,
  updatePayPalSettings,
  getRazorpaySettings,
  updateRazorpaySettings,
};

