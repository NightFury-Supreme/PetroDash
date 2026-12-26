const Egg = require('../../models/Egg');
const Location = require('../../models/Location');
const { sendMailTemplate } = require('../../lib/mail');
const { writeAudit } = require('../../middleware/audit');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveSafeMediaUrl(rawUrl, backendUrl) {
  const value = String(rawUrl || '').trim();
  if (!value) return null;
  if (value.startsWith('/') && !value.startsWith('//')) {
    const base = String(backendUrl || '').replace(/\/$/, '');
    return base ? `${base}${value}` : value;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch (err) {
    process.stderr.write(`[ServerMail] Invalid media URL ignored: ${err?.message || err}\n`);
    return null;
  }
}

function buildMediaLabelHtml(name, mediaUrl, backendUrl, imgStyle) {
  const safeName = escapeHtml(name || 'Unknown');
  const safeUrl = resolveSafeMediaUrl(mediaUrl, backendUrl);
  if (!safeUrl) return safeName;
  return `<img src="${escapeHtml(safeUrl)}" alt="" style="${imgStyle}" />${safeName}`;
}

async function sendServerDeletedEmail(user, server, serverIdentifier, reqHost = '') {
  if (!user?.email) return;
  try {
    const egg = await Egg.findById(server.eggId);
    const location = await Location.findById(server.locationId);
    const backendUrl = (process.env.API_URL || process.env.BACKEND_URL)
      ? (process.env.API_URL || process.env.BACKEND_URL).replace(/\/$/, '')
      : reqHost;

    const eggHtml = buildMediaLabelHtml(
      egg?.name || 'Unknown Egg',
      egg?.icon,
      backendUrl,
      'width: 20px; height: 20px; vertical-align: middle; margin-right: 8px; border-radius: 4px;'
    );
    const locationHtml = buildMediaLabelHtml(
      location?.name || location?.short || 'Unknown Location',
      location?.flag,
      backendUrl,
      'width: 20px; height: 15px; border-radius: 2px; vertical-align: middle; margin-right: 8px; box-shadow: 0 1px 2px rgba(0,0,0,0.2);'
    );

    await sendMailTemplate({
      to: user.email,
      templateKey: 'serverDeleted',
      data: {
        username: user.username,
        serverName: server.name,
        serverId: serverIdentifier || server.panelServerId || server.publicId,
        cpu: server.limits?.cpuPercent || 0,
        ram: server.limits?.memoryMb || 0,
        disk: server.limits?.diskMb || 0,
        databases: server.limits?.databases || 0,
        ports: server.limits?.allocations || 0,
        eggHtml,
        locationHtml,
      },
    });
  } catch (mailErr) {
    process.stderr.write(`[ServerMail] Failed to send serverDeleted email for ${server.publicId}: ${mailErr?.message || mailErr}\n`);
    writeAudit(null, 'server.email.send_failed', 'server', server.publicId, {
      template: 'serverDeleted',
      error: mailErr.message,
      success: false,
      severity: 'ERROR',
      category: 'system_event',
    }).catch((auditErr) => {
      process.stderr.write(`[ServerMail] Failed to write email failure audit: ${auditErr?.message || auditErr}\n`);
    });
  }
}

module.exports = {
  escapeHtml,
  resolveSafeMediaUrl,
  buildMediaLabelHtml,
  sendServerDeletedEmail,
};
