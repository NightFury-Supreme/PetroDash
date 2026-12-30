const nodemailer = require('nodemailer');
const Email = require('../models/Email');
const AppError = require('../utils/AppError');
const { getSettings } = require('./settings');

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeImageUrl(raw) {
  const str = String(raw || '').trim();
  if (!str) return '';
  try {
    const parsed = new URL(str);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

async function getTransport() {
  const emailSettings = await Email.getOrCreate();
  const smtp = emailSettings.smtp || {};

  const host = String(smtp.host || '').trim();
  const user = String(smtp.user || '').trim();
  const pass = String(smtp.pass || '').trim();

  if (!host || !user || !pass) {
    throw AppError.badRequest('SMTP not configured. Please configure SMTP settings in admin panel.', 'ERR_SMTP_NOT_CONFIGURED');
  }

  const port = Number(smtp.port || 587);
  let secure = Boolean(smtp.secure);
  if (port === 587) secure = false;
  if (port === 465) secure = true;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS: port === 587,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: { user, pass },
  });
}

function renderTemplateFromEmail(templateKey, data) {
  const templates = require('../config/emailTemplates');
  const tpl = templates[templateKey] || {};
  const subjectTpl = tpl.subject || '';
  const htmlTpl = tpl.html || '';
  const textTpl = tpl.text || '';
  const rawKeys = new Set(['logoHtml', 'eggHtml', 'locationHtml']);
  const safeHex = (val, fallback) => (/^#[0-9a-fA-F]{3,8}$/.test(String(val || '').trim()) ? String(val).trim() : fallback);
  const interpolateText = (str) =>
    String(str || '').replace(/{{\s*(\w+)\s*}}/g, (_, k) => (data && data[k] != null ? String(data[k]) : ''));
  const interpolateHtml = (str) =>
    String(str || '').replace(/{{\s*(\w+)\s*}}/g, (_, k) => {
      if (!data || data[k] == null) return '';
      const val = String(data[k]);
      if (k === 'statusColor') return safeHex(val, '#A1A1AA');
      if (k === 'statusBg' || k === 'statusBorder') return safeHex(val, '#222222');
      if (rawKeys.has(k)) return val;
      return escapeHtml(val);
    });
  return {
    subject: interpolateText(subjectTpl),
    htmlBody: interpolateHtml(htmlTpl),
    text: interpolateText(textTpl),
  };
}

async function sendMail({ to, subject, text, html, attachments, fromName }) {
  const emailSettings = await Email.getOrCreate();
  const fromEmail = String(emailSettings.smtp?.fromEmail || emailSettings.smtp?.user || '').trim();

  let resolvedFromName = fromName;
  if (!resolvedFromName) {
    try {
      const settings = await getSettings();
      resolvedFromName = settings?.siteName || '';
    } catch (settingsErr) {
      process.stderr.write(`[Mail] getSettings failed: ${settingsErr.message}\n`);
      resolvedFromName = '';
    }
  }

  const from = resolvedFromName ? { name: resolvedFromName, address: fromEmail } : fromEmail;
  const transport = await getTransport();
  return transport.sendMail({ from, to, subject, text, html, attachments });
}

async function sendMailTemplate({ to, templateKey, data, attachments }) {
  const emailDoc = await Email.getOrCreate();
  const { TEMPLATE_GROUP_MAP } = require('./emailNotifications');
  const group = TEMPLATE_GROUP_MAP[templateKey];
  if (group) {
    if (emailDoc?.smtp && emailDoc.smtp.enabled === false) return null;
    if (emailDoc?.notifications && emailDoc.notifications[group] === false) return null;
  }

  let siteName = '';
  let siteIcon = '';
  try {
    const settings = await getSettings();
    siteName = settings?.siteName || '';
    siteIcon = settings?.siteIcon || '';
  } catch (tplSettingsErr) {
    process.stderr.write(`[Mail] template getSettings failed: ${tplSettingsErr.message}\n`);
  }

  const frontendUrl = process.env.FRONTEND_URL || '';
  let logoUrl = siteIcon || '/logo.svg';
  if (logoUrl && !logoUrl.startsWith('http')) {
    const baseUrl = (logoUrl === '/logo.svg' ? frontendUrl : (process.env.API_URL || process.env.BACKEND_URL || frontendUrl)) || '';
    logoUrl = `${baseUrl}${logoUrl.startsWith('/') ? '' : '/'}${logoUrl}`;
  }

  const safeLogoUrl = escapeHtml(sanitizeImageUrl(logoUrl));
  const safeSiteName = escapeHtml(siteName);
  const logoHtml = `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0; padding: 0; border-collapse: collapse;">
      <tr>
        ${safeLogoUrl ? `<td valign="middle" style="padding-right: 10px;"><img src="${safeLogoUrl}" alt="${safeSiteName}" style="height: 26px; width: auto; max-width: 120px; object-fit: contain; display: block;" /></td>` : ''}
        <td valign="middle">
          <span style="color: #FFFFFF; font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; font-size: 15px; font-weight: 600; letter-spacing: -0.02em;">${safeSiteName}</span>
        </td>
      </tr>
    </table>
  `;

  const enriched = { siteName, siteIcon, logoUrl, logoHtml, frontendUrl, ...(data || {}) };
  const { subject, htmlBody, text } = renderTemplateFromEmail(templateKey, enriched);
  return sendMail({ to, subject, text, html: htmlBody, attachments, fromName: siteName });
}

module.exports = { sendMail, sendMailTemplate, escapeHtml };
