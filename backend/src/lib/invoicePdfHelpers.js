const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { isInsideCdn } = require('../middleware/upload');
const { normalizeCurrencyCode, getCurrencyDecimals } = require('../config/currencies');
const Email = require('../models/Email');

const WIN_ANSI_SAFE_RE = /^[\x20-\x7E\xA0-\xFF\u20AC\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]+$/;
const DEFAULT_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff6b6b"/><stop offset="50%" stop-color="#feca57"/><stop offset="100%" stop-color="#48dbfb"/></linearGradient></defs><path d="M150 280 C 90 230, 60 180, 70 110 C 80 60, 130 30, 180 40 C 220 50, 240 90, 220 140 C 210 170, 190 200, 150 280 Z" fill="url(#g)" stroke="#222" stroke-width="2" stroke-linejoin="round"/></svg>`;
const logoBufferCache = new Map();
const MAX_LOGO_CACHE = 8;

const colors = {
  bg: '#101010',
  border: '#2A2A2A',
  textPrimary: '#FFFFFF',
  textSecondary: '#CCCCCC',
  textMuted: '#999999',
  orange: '#F97316',
  orangeDarkText: '#FB923C',
  orangeBoxBg: '#1A110D',
  orangeBoxBorder: '#331D12',
  emerald: '#10B981',
  emeraldText: '#34D399',
  emeraldBoxBg: '#092116',
  emeraldBoxBorder: '#0F3826',
  amber: '#F59E0B',
  amberText: '#FBBF24',
  amberBoxBg: '#1F1809',
  amberBoxBorder: '#453210',
  red: '#EF4444',
  redText: '#F87171',
  redBoxBg: '#220D0D',
  redBoxBorder: '#4C1A1A',
  tableHeaderBg: '#161616',
  darkGrayLabel: '#888888',
  mediumGray: '#BBBBBB',
};

function clearInvoiceLogoCache() {
  logoBufferCache.clear();
}

function writeLogoCache(key, buf) {
  if (logoBufferCache.size >= MAX_LOGO_CACHE) {
    const oldest = logoBufferCache.keys().next().value;
    if (oldest !== undefined) logoBufferCache.delete(oldest);
  }
  logoBufferCache.set(key, buf);
}

async function resolveInvoiceDomain(settings, frontendHost) {
  const invoiceCfg = settings?.payments?.invoice || settings?.payments?.paypal || {};
  const brand = invoiceCfg.businessName || settings?.payments?.paypal?.businessName || settings?.siteName || '';
  const envUrl = process.env.FRONTEND_URL || process.env.APP_URL || process.env.BACKEND_URL;
  let envHost = '';
  if (envUrl) {
    try {
      envHost = new URL(envUrl).host;
    } catch {
      envHost = String(envUrl).replace(/^https?:\/\//, '').split('/')[0];
    }
  }

  let host = frontendHost;
  if (host && host.startsWith('http')) {
    try {
      host = new URL(host).host;
    } catch {
      host = String(host).replace(/^https?:\/\//, '').split('/')[0];
    }
  }

  const siteUrl = envHost || host || '';
  const address = invoiceCfg.businessAddress || settings?.payments?.paypal?.businessAddress || siteUrl || '';
  let supportEmail = '';
  try {
    const emailCfg = await Email.getOrCreate();
    supportEmail = emailCfg?.smtp?.fromEmail || '';
  } catch (err) {
    process.stderr.write(`[InvoicePDF] Failed to load email settings: ${err?.message || err}\n`);
  }

  return { brand, siteUrl, address, supportEmail, host };
}

function getInvoiceStatusMeta(status) {
  const s = String(status || 'COMPLETED').toUpperCase();
  if (s === 'REFUNDED') {
    return {
      title: 'PAYMENT REFUNDED',
      subtitle: 'This payment has been refunded.',
      badge: 'Refunded',
      bg: colors.amberBoxBg,
      border: colors.amberBoxBorder,
      stroke: colors.amber,
      text: colors.amberText,
    };
  }
  if (s === 'FAILED') {
    return {
      title: 'PAYMENT FAILED',
      subtitle: 'This payment could not be completed.',
      badge: 'Failed',
      bg: colors.redBoxBg,
      border: colors.redBoxBorder,
      stroke: colors.red,
      text: colors.redText,
    };
  }
  if (s === 'VOIDED') {
    return {
      title: 'PAYMENT VOIDED',
      subtitle: 'This checkout was cancelled before capture.',
      badge: 'Voided',
      bg: colors.tableHeaderBg,
      border: colors.border,
      stroke: colors.textMuted,
      text: colors.textSecondary,
    };
  }
  if (s === 'CREATED' || s === 'PENDING') {
    return {
      title: 'PAYMENT PENDING',
      subtitle: 'Awaiting payment confirmation.',
      badge: 'Pending',
      bg: colors.amberBoxBg,
      border: colors.amberBoxBorder,
      stroke: colors.amber,
      text: colors.amberText,
    };
  }
  return {
    title: 'PAYMENT COMPLETED',
    subtitle: 'Payment has been successfully captured.',
    badge: 'Paid',
    bg: colors.emeraldBoxBg,
    border: colors.emeraldBoxBorder,
    stroke: colors.emerald,
    text: colors.emeraldText,
  };
}

function formatInvoiceInterval(payment, plan) {
  if (payment?.itemType === 'credit_topup') return 'One-time';
  const raw = String(payment?.meta?.billingCycle || plan?.interval || '').toLowerCase();
  if (raw === 'semi-annual' || raw === 'semi_annual') return 'Semi-Annual';
  if (raw === 'quarterly') return 'Quarterly';
  if (raw === 'annual' || raw === 'yearly') return 'Annual';
  if (raw === 'monthly') return 'Monthly';
  if (raw === 'lifetime') return 'Lifetime';
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : 'One-time';
}

async function renderSvgOrImageBuffer(sourceBuffer) {
  return sharp(sourceBuffer, { density: 144 })
    .resize(80, 80, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

async function resolveInvoiceLogoBuffer(targetIcon) {
  const cacheKey = targetIcon && typeof targetIcon === 'string' && targetIcon.startsWith('/cdn/')
    ? targetIcon
    : '__default__';
  if (logoBufferCache.has(cacheKey)) {
    return logoBufferCache.get(cacheKey);
  }

  let logoBuffer = null;
  let usedFallback = false;
  if (cacheKey !== '__default__') {
    try {
      const cdnDir = path.resolve(__dirname, '../../cdn');
      const relativeTarget = path.basename(cacheKey.replace(/^\/cdn\//, ''));
      const localPath = path.resolve(cdnDir, relativeTarget);
      if (isInsideCdn(localPath, cdnDir)) {
        const fileBuf = await fs.promises.readFile(localPath);
        logoBuffer = await renderSvgOrImageBuffer(fileBuf);
      }
    } catch (iconLoadError) {
      if (iconLoadError?.code !== 'ENOENT') {
        process.stderr.write(`[InvoicePDF] CDN logo load failed: ${iconLoadError.message}\n`);
      }
    }
  }

  if (!logoBuffer) {
    usedFallback = cacheKey !== '__default__';
    if (logoBufferCache.has('__default__')) {
      return logoBufferCache.get('__default__');
    }
    try {
      const feLogoPath = path.resolve(__dirname, '../../../frontend/public/logo.svg');
      let svgBuffer;
      try {
        svgBuffer = await fs.promises.readFile(feLogoPath);
      } catch {
        svgBuffer = Buffer.from(DEFAULT_LOGO_SVG, 'utf8');
      }
      logoBuffer = await renderSvgOrImageBuffer(svgBuffer);
    } catch (fallbackErr) {
      process.stderr.write(`[InvoicePDF] default logo render failed: ${fallbackErr.message}\n`);
    }
  }

  if (logoBuffer) writeLogoCache(usedFallback ? '__default__' : cacheKey, logoBuffer);
  return logoBuffer;
}

async function renderInvoiceLogo(doc, settings, _host, _protocol, margin, y, pdfColors) {
  const logoBuffer = await resolveInvoiceLogoBuffer(settings?.siteIcon);
  if (logoBuffer) {
    doc.image(logoBuffer, margin, y, { width: 40, height: 40 });
    return;
  }

  doc.roundedRect(margin, y, 40, 40, 8).fillAndStroke(pdfColors.orangeBoxBg, pdfColors.orangeBoxBorder);
  doc.save();
  doc.translate(margin + 10, y + 10);
  doc.scale(0.8);
  doc.lineWidth(2).strokeColor(pdfColors.orange);
  doc.path('M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z').stroke();
  doc.path('M14 2v6h6').stroke();
  doc.path('M16 13H8').stroke();
  doc.path('M16 17H8').stroke();
  doc.path('M10 9H8').stroke();
  doc.restore();
}

function formatInvoiceCurrency(amount, currency, locale = 'en-US', options = {}) {
  const code = normalizeCurrencyCode(currency);
  const decimals = getCurrencyDecimals(code);
  const num = Number(amount) || 0;
  const safeLocale = (locale && Intl.NumberFormat.supportedLocalesOf([locale])[0]) || 'en-US';
  const formatted = new Intl.NumberFormat(safeLocale, {
    style: 'currency',
    currency: code,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
  if (WIN_ANSI_SAFE_RE.test(formatted)) return formatted;
  const localizedPlain = new Intl.NumberFormat(safeLocale, {
    style: 'decimal',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
  const plain = WIN_ANSI_SAFE_RE.test(localizedPlain)
    ? localizedPlain
    : new Intl.NumberFormat('en-US', {
      style: 'decimal',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(num);
  return options.codeBelow ? plain : `${code} ${plain}`;
}

function formatInvoiceDate(value, locale = 'en-US', options = {}, includeTime = false) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'N/A';
  const safeLocale = (locale && Intl.DateTimeFormat.supportedLocalesOf([locale])[0]) || 'en-US';
  const formatted = new Intl.DateTimeFormat(safeLocale, { ...options, timeZone: 'UTC' }).format(date);
  if (WIN_ANSI_SAFE_RE.test(formatted)) return includeTime ? `${formatted} UTC` : formatted;
  const iso = date.toISOString();
  return includeTime ? `${iso.replace('T', ' ').slice(0, 16)} UTC` : iso.slice(0, 10);
}

module.exports = {
  colors,
  resolveInvoiceDomain,
  getInvoiceStatusMeta,
  formatInvoiceInterval,
  formatInvoiceCurrency,
  formatInvoiceDate,
  renderInvoiceLogo,
  clearInvoiceLogoCache,
};
