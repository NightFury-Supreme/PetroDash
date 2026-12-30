const Email = require('../models/Email');
const { getSettings } = require('./settings');

const EMAIL_NOTIFICATION_DEFAULTS = Object.freeze({
  billing: true,
  subscriptions: true,
  servers: true,
  reminders: true,
  adminActions: true,
  security: true,
  tickets: true,
  rewards: true,
});

const TEMPLATE_GROUP_MAP = Object.freeze({
  planPurchased: 'billing',
  creditTopUp: 'billing',
  paymentFailed: 'billing',
  paymentRefunded: 'billing',
  planGrantedByAdmin: 'adminActions',
  planRemovedByAdmin: 'adminActions',
  planExpired: 'billing',
  subscriptionActivated: 'subscriptions',
  subscriptionCharged: 'subscriptions',
  subscriptionPaymentFailed: 'subscriptions',
  subscriptionPaused: 'subscriptions',
  subscriptionResumed: 'subscriptions',
  subscriptionCanceled: 'subscriptions',
  subscriptionExpired: 'subscriptions',
  serverCreated: 'servers',
  serverDeleted: 'servers',
  serverRenewed: 'servers',
  serverRenewedByAdmin: 'adminActions',
  serverRenewalReminder: 'reminders',
  serverSuspendedRenewal: 'reminders',
  serverSuspendedAdmin: 'servers',
  serverUnsuspended: 'servers',
  serverLowBalance: 'reminders',
  serverStoppedLowBalance: 'reminders',
  serverCreationFailed: 'servers',
  serverDeletedByAdmin: 'adminActions',
  serverTransferred: 'adminActions',
  serverResourcesUpdated: 'adminActions',
  serverReinstalled: 'servers',
  accountBanned: 'adminActions',
  accountDeletedByAdmin: 'adminActions',
  accountUnbanned: 'adminActions',
  accountRoleChanged: 'adminActions',
  passwordChangedByAdmin: 'adminActions',
  twoFactorResetByAdmin: 'adminActions',
  oauthUnlinkedByAdmin: 'adminActions',
  sessionsRevokedByAdmin: 'adminActions',
  coinsAdjustedByAdmin: 'adminActions',
  resourcesAdjustedByAdmin: 'adminActions',
  loginAlert: 'security',
  emailChanged: 'security',
  passwordChanged: 'security',
  twoFactorEnabled: 'security',
  twoFactorDisabled: 'security',
  oauthLinked: 'security',
  oauthUnlinked: 'security',
  panelPasswordReset: 'security',
  ticketCreated: 'tickets',
  ticketReply: 'tickets',
  ticketResolved: 'tickets',
  ticketClosed: 'tickets',
  ticketReopened: 'tickets',
  giftRedeemed: 'rewards',
  referralRewardEarned: 'rewards',
});

function getFrontendBase() {
  let base = String(process.env.FRONTEND_URL || process.env.API_URL || '').trim().replace(/\/+$/, '');
  if (base && !/^https?:\/\//i.test(base)) base = `https://${base}`;
  return base;
}

function buildActionUrl(path) {
  const base = getFrontendBase();
  const cleanPath = String(path || '/dashboard').startsWith('/') ? String(path || '/dashboard') : `/${path}`;
  return base ? `${base}${cleanPath}` : cleanPath;
}

function formatDateTimeUtc(value) {
  if (!value) return 'N/A';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

async function formatCurrencyDisplay(amount, currency = 'USD') {
  const code = String(currency || 'USD').toUpperCase();
  try {
    const settings = await getSettings();
    const locale = settings?.payments?.invoice?.currencyLocale || settings?.payments?.paypal?.currencyLocale || 'en-US';
    return new Intl.NumberFormat(locale, { style: 'currency', currency: code }).format(Number(amount || 0));
  } catch {
    return `${Number(amount || 0).toFixed(2)} ${code}`;
  }
}

function formatResourcesSummary(res = {}) {
  const parts = [];
  if (res.cpuPercent) parts.push(`${res.cpuPercent}% CPU`);
  if (res.memoryMb) parts.push(`${res.memoryMb} MB RAM`);
  if (res.diskMb) parts.push(`${res.diskMb} MB Disk`);
  if (res.serverSlots) parts.push(`${res.serverSlots} server ${res.serverSlots === 1 ? 'slot' : 'slots'}`);
  if (res.databases) parts.push(`${res.databases} ${res.databases === 1 ? 'database' : 'databases'}`);
  if (res.backups) parts.push(`${res.backups} ${res.backups === 1 ? 'backup' : 'backups'}`);
  if (res.allocations) parts.push(`${res.allocations} ${res.allocations === 1 ? 'allocation' : 'allocations'}`);
  return parts.length > 0 ? parts.join(', ') : 'None';
}

async function isTemplateAllowed(templateKey) {
  const group = TEMPLATE_GROUP_MAP[templateKey];
  if (!group) return true;
  const emailDoc = await Email.getOrCreate();
  if (emailDoc?.smtp && emailDoc.smtp.enabled === false) return false;
  const prefs = emailDoc?.notifications || {};
  return prefs[group] !== false;
}

async function safeSendEmail(templateKey, to, data = {}, attachments = undefined) {
  if (!to) return false;
  try {
    const allowed = await isTemplateAllowed(templateKey);
    if (!allowed) return false;
    const { sendMailTemplate } = require('./mail');
    await sendMailTemplate({
      to,
      templateKey,
      data: {
        frontendUrl: getFrontendBase(),
        ...data,
      },
      attachments,
    });
    return true;
  } catch (err) {
    process.stderr.write(`[Email] ${templateKey} failed: ${err?.message || err}\n`);
    return false;
  }
}

module.exports = {
  EMAIL_NOTIFICATION_DEFAULTS,
  TEMPLATE_GROUP_MAP,
  getFrontendBase,
  buildActionUrl,
  formatDateTimeUtc,
  formatCurrencyDisplay,
  formatResourcesSummary,
  isTemplateAllowed,
  safeSendEmail,
};
