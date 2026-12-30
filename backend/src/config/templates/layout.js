const ACCENTS = {
  orange: { color: '#FF5722', soft: '#FF7A50' },
  green: { color: '#10B981', soft: '#34D399' },
  red: { color: '#EF4444', soft: '#F87171' },
  amber: { color: '#F59E0B', soft: '#FBBF24' },
  blue: { color: '#3B82F6', soft: '#60A5FA' },
  neutral: { color: '#71717A', soft: '#A1A1AA' },
};

const FONT_SANS = "'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const FONT_MONO = "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";

function renderSectionHeading(title) {
  if (!title) return '';
  return `<div style="margin-bottom: 10px; color: #666666; font-family: ${FONT_SANS}; font-size: 10px; font-weight: 600; letter-spacing: 0.09em; text-transform: uppercase;">${title}</div>`;
}

function renderSummaryRows(items = [], title = '') {
  if (!Array.isArray(items) || items.length === 0) return '';
  const rows = items.map((item, idx) => {
    const borderTop = idx > 0 ? 'border-top: 1px solid #1C1C1C;' : '';
    const valueFont = item.mono ? FONT_MONO : FONT_SANS;
    const valueSize = item.mono ? '12px' : '13px';
    return `<tr>
      <td style="padding: 11px 0; ${borderTop} color: #777777; font-family: ${FONT_SANS}; font-size: 13px; line-height: 1.4; vertical-align: top; width: 42%;">${item.label}</td>
      <td align="right" style="padding: 11px 0 11px 16px; ${borderTop} color: #E5E5E5; font-family: ${valueFont}; font-size: ${valueSize}; font-weight: 500; line-height: 1.4; text-align: right; vertical-align: top; word-break: break-word; font-variant-numeric: tabular-nums;">${item.value}</td>
    </tr>`;
  }).join('');
  return `<div style="margin-top: 24px;">
    ${renderSectionHeading(title)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; border-top: 1px solid #222222; border-bottom: 1px solid #222222;">${rows}</table>
  </div>`;
}

function renderResourceGrid(items = [], title = '') {
  if (!Array.isArray(items) || items.length === 0) return '';
  const rows = [];
  for (let i = 0; i < items.length; i += 2) {
    const left = items[i];
    const right = items[i + 1];
    const isLastOdd = !right;
    const topBorder = i > 0 ? 'border-top: 1px solid #1C1C1C;' : '';
    const cellInner = (item) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse;"><tr>
      <td style="color: #777777; font-family: ${FONT_SANS}; font-size: 12px; line-height: 1.4; vertical-align: middle;">${item.label}</td>
      <td align="right" style="padding-left: 10px; color: #FFFFFF; font-family: ${item.mono ? FONT_MONO : FONT_SANS}; font-size: 12px; font-weight: 600; line-height: 1.4; text-align: right; vertical-align: middle; font-variant-numeric: tabular-nums; white-space: nowrap;">${item.value}</td>
    </tr></table>`;
    if (isLastOdd) {
      rows.push(`<tr><td colspan="2" style="padding: 11px 12px; ${topBorder}">${cellInner(left)}</td></tr>`);
    } else {
      rows.push(`<tr>
        <td width="50%" style="padding: 11px 12px; ${topBorder} border-right: 1px solid #1C1C1C; vertical-align: middle;">${cellInner(left)}</td>
        <td width="50%" style="padding: 11px 12px; ${topBorder} vertical-align: middle;">${cellInner(right)}</td>
      </tr>`);
    }
  }
  return `<div style="margin-top: 24px;">
    ${renderSectionHeading(title)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; border-top: 1px solid #222222; border-bottom: 1px solid #222222;">${rows.join('')}</table>
  </div>`;
}

function renderSection(section) {
  if (!section || !Array.isArray(section.items) || section.items.length === 0) return '';
  return section.layout === 'grid'
    ? renderResourceGrid(section.items, section.title)
    : renderSummaryRows(section.items, section.title);
}

function renderCodeBox(codeBox) {
  if (!codeBox) return '';
  return `<div style="margin-top: 24px; border: 1px solid #222222; border-radius: 10px; background-color: #141414; padding: 24px 20px; text-align: center;">
    <div style="margin-bottom: 10px; color: #666666; font-family: ${FONT_SANS}; font-size: 10px; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase;">${codeBox.label}</div>
    <div style="color: #FFFFFF; font-family: ${FONT_MONO}; font-size: 32px; font-weight: 700; letter-spacing: 0.28em; line-height: 1.25; padding-left: 0.28em;">${codeBox.value}</div>
    ${codeBox.caption ? `<div style="margin-top: 12px; color: #777777; font-family: ${FONT_SANS}; font-size: 12px; line-height: 1.5;">${codeBox.caption}</div>` : ''}
  </div>`;
}

function renderQuoteBox(quoteBox) {
  if (!quoteBox) return '';
  return `<div style="margin-top: 24px; border: 1px solid #222222; border-radius: 8px; background-color: #141414; padding: 16px 18px;">
    <div style="margin-bottom: 8px; color: #666666; font-family: ${FONT_SANS}; font-size: 10px; font-weight: 600; letter-spacing: 0.09em; text-transform: uppercase;">${quoteBox.label}</div>
    <div style="color: #D4D4D4; font-family: ${FONT_SANS}; font-size: 13px; line-height: 1.65; white-space: pre-wrap;">${quoteBox.value}</div>
  </div>`;
}

function renderHeroStat(heroStat, fallbackColor) {
  if (!heroStat) return '';
  const metaColor = ACCENTS[heroStat.metaTone]?.soft || fallbackColor;
  return `<div style="margin-top: 24px; border-top: 1px solid #222222; border-bottom: 1px solid #222222; padding: 16px 0;">
    <div style="margin-bottom: 6px; color: #666666; font-family: ${FONT_SANS}; font-size: 10px; font-weight: 600; letter-spacing: 0.09em; text-transform: uppercase;">${heroStat.label}</div>
    <div style="color: #FFFFFF; font-family: ${FONT_SANS}; font-size: 17px; font-weight: 600; line-height: 1.4;">${heroStat.value}</div>
    ${heroStat.meta ? `<div style="margin-top: 6px; color: ${metaColor}; font-family: ${FONT_SANS}; font-size: 12px; font-weight: 500; font-variant-numeric: tabular-nums;">${heroStat.meta}</div>` : ''}
  </div>`;
}

function renderNotice(notice, fallbackPalette) {
  if (!notice) return '';
  const p = ACCENTS[notice.tone] || fallbackPalette;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; margin-top: 24px;">
    <tr>
      <td style="border-left: 2px solid ${p.color}; padding: 2px 0 2px 14px;">
        <div style="color: #E5E5E5; font-family: ${FONT_SANS}; font-size: 12px; font-weight: 600; line-height: 1.4; margin-bottom: 4px;">${notice.title}</div>
        <div style="color: #888888; font-family: ${FONT_SANS}; font-size: 12px; line-height: 1.6;">${notice.body}</div>
      </td>
    </tr>
  </table>`;
}

function renderStatusDot(label, color) {
  if (!label) return '';
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;"><tr>
    <td style="vertical-align: middle; padding-right: 6px;"><span style="display: inline-block; width: 6px; height: 6px; border-radius: 999px; background-color: ${color};"></span></td>
    <td style="vertical-align: middle; color: ${color}; font-family: ${FONT_SANS}; font-size: 11px; font-weight: 500; letter-spacing: 0.02em; white-space: nowrap;">${label}</td>
  </tr></table>`;
}

function buildEmailTemplate({
  subject,
  preheader = '',
  eyebrow,
  title,
  statusLabel = '',
  statusColor = '',
  greeting = 'Hi {{username}},',
  paragraphs = [],
  heroStat = null,
  codeBox = null,
  quoteBox = null,
  detailsTitle = '',
  details = [],
  detailsLayout = 'rows',
  sections = [],
  notice = null,
  cta = null,
  secondaryNote = '',
  accent = 'orange',
  text,
}) {
  const palette = ACCENTS[accent] || ACCENTS.orange;
  const resolvedStatusColor = statusColor || palette.soft;
  const bodyHtml = paragraphs
    .map((p, i) => `<p style="margin: ${i === 0 && !greeting ? '18px' : '12px'} 0 0; color: #9CA3AF; font-family: ${FONT_SANS}; font-size: 14px; line-height: 1.65;">${p}</p>`)
    .join('')
    .replace(/<strong>/g, '<strong style="color: #FFFFFF; font-weight: 600;">');

  const resolvedSections = Array.isArray(sections) && sections.length > 0
    ? sections
    : (Array.isArray(details) && details.length > 0
        ? [{ title: detailsTitle || 'Details', layout: detailsLayout, items: details }]
        : []);

  const sectionsHtml = resolvedSections.map(renderSection).join('');
  const ctaHtml = cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; margin-top: 26px;">
        <tr>
          <td style="border-radius: 8px; background-color: #FF5722;">
            <a href="${cta.href || '{{actionUrl}}'}" style="display: inline-block; padding: 10px 20px; border-radius: 8px; background-color: #FF5722; color: #FFFFFF; font-family: ${FONT_SANS}; font-size: 13px; font-weight: 500; line-height: 1.2; text-decoration: none; white-space: nowrap;">${cta.label} &rarr;</a>
          </td>
        </tr>
      </table>`
    : '';
  const secondaryHtml = secondaryNote
    ? `<p style="margin: 22px 0 0; color: #666666; font-family: ${FONT_SANS}; font-size: 12px; line-height: 1.6;">${secondaryNote}</p>`
    : '';
  const preheaderHtml = preheader
    ? `<div style="display: none; max-height: 0; max-width: 0; overflow: hidden; opacity: 0; mso-hide: all;">${preheader}</div>`
    : '';
  const year = new Date().getFullYear();

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <meta name="supported-color-schemes" content="dark" />
</head>
<body style="margin: 0; padding: 0; background-color: #0A0A0A; color: #DDDDDD; font-family: ${FONT_SANS}; -webkit-font-smoothing: antialiased;">
  ${preheaderHtml}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; background-color: #0A0A0A;">
    <tr>
      <td align="center" style="padding: 32px 14px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 560px; border-collapse: separate; border-spacing: 0; background-color: #0F0F0F; border: 1px solid #222222; border-radius: 12px; overflow: hidden;">
          <tr>
            <td style="padding: 18px 26px; background-color: #121212; border-bottom: 1px solid #222222;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td valign="middle">{{logoHtml}}</td>
                  ${statusLabel ? `<td align="right" valign="middle" style="padding-left: 12px;">${renderStatusDot(statusLabel, resolvedStatusColor)}</td>` : ''}
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding: 28px 26px 30px; background-color: #0F0F0F;">
              <div style="color: ${palette.color}; font-family: ${FONT_SANS}; font-size: 10px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase;">${eyebrow}</div>
              <h1 style="margin: 8px 0 0; color: #FFFFFF; font-family: ${FONT_SANS}; font-size: 22px; font-weight: 600; line-height: 1.25; letter-spacing: -0.025em;">${title}</h1>
              ${greeting ? `<p style="margin: 18px 0 0; color: #D4D4D4; font-family: ${FONT_SANS}; font-size: 14px; font-weight: 500; line-height: 1.5;">${greeting}</p>` : ''}
              ${bodyHtml}
              ${heroStat ? renderHeroStat(heroStat, palette.soft) : ''}
              ${codeBox ? renderCodeBox(codeBox) : ''}
              ${quoteBox ? renderQuoteBox(quoteBox) : ''}
              ${sectionsHtml}
              ${renderNotice(notice, palette)}
              ${ctaHtml}
              ${secondaryHtml}
            </td>
          </tr>
          <tr>
            <td style="padding: 16px 26px; background-color: #111111; border-top: 1px solid #1C1C1C;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="color: #888888; font-family: ${FONT_SANS}; font-size: 12px; font-weight: 600;">{{siteName}}</td>
                  <td align="right" style="color: #555555; font-family: ${FONT_SANS}; font-size: 11px; text-align: right;">&copy; ${year} {{siteName}}</td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  return { subject, html, text };
}

module.exports = { buildEmailTemplate };
