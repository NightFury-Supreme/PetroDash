const PendingDeletion = require('../../models/PendingDeletion');
const { forceDeleteServer } = require('../../services/pterodactyl');
const { sendMailTemplate } = require('../../lib/mail');
const { buildMediaLabelHtml } = require('./server.mail');

const SERVER_LIMIT_KEYS = ['diskMb', 'memoryMb', 'cpuPercent', 'backups', 'databases', 'allocations'];

function isQueueablePanelError(err) {
  const status = err?.response?.status;
  if (!status) return true;
  return status === 429 || status >= 500;
}

function buildPanelPlatformLimits(limits, location) {
  const platform = location?.platform || {};
  const swap = Number.isFinite(Number(platform.swapMb)) ? Number(platform.swapMb) : 0;
  const ioRaw = Number(platform.blockIoWeight);
  const io = Number.isFinite(ioRaw) && ioRaw >= 10 && ioRaw <= 1000 ? ioRaw : 500;
  const result = {
    memory: limits.memoryMb,
    swap,
    disk: limits.diskMb,
    io,
    cpu: limits.cpuPercent,
  };
  const threads = typeof platform.cpuPinning === 'string' ? platform.cpuPinning.trim() : '';
  if (threads) result.threads = threads;
  return result;
}

function buildResizePayload(allocationId, newLimits, panelServer, location) {
  const panelLimits = panelServer?.limits || {};
  const platform = location?.platform || {};
  const swap = Number.isFinite(Number(panelLimits.swap))
    ? Number(panelLimits.swap)
    : Number.isFinite(Number(platform.swapMb))
      ? Number(platform.swapMb)
      : 0;
  const ioRaw = Number(panelLimits.io ?? platform.blockIoWeight);
  const io = Number.isFinite(ioRaw) && ioRaw >= 10 && ioRaw <= 1000 ? ioRaw : 500;
  const payload = {
    allocation: allocationId,
    memory: newLimits.memoryMb,
    swap,
    disk: newLimits.diskMb,
    io,
    cpu: newLimits.cpuPercent,
    databases: newLimits.databases,
    allocations: newLimits.allocations,
    backups: newLimits.backups,
  };
  const threads = panelLimits.threads ?? (
    typeof platform.cpuPinning === 'string' && platform.cpuPinning.trim() ? platform.cpuPinning.trim() : undefined
  );
  if (threads !== undefined && threads !== null && String(threads).trim() !== '') {
    payload.threads = String(threads).trim();
  }
  return payload;
}

async function compensateOrphanPanelServer(panelServerId) {
  if (!panelServerId) return;
  try {
    await forceDeleteServer(panelServerId);
  } catch (deleteErr) {
    if (deleteErr?.response?.status === 404) return;
    process.stderr.write(`[ServerCreate] Failed to delete orphan panel server ${panelServerId}: ${deleteErr?.message || deleteErr}\n`);
    try {
      await PendingDeletion.create({ resourceType: 'server', panelId: panelServerId });
    } catch (queueErr) {
      process.stderr.write(`[ServerCreate] Failed to queue orphan deletion ${panelServerId}: ${queueErr?.message || queueErr}\n`);
    }
  }
}

async function sendServerCreatedEmail(user, created, egg, location, panelServer, reqHost) {
  if (!user?.email) return;
  const backendUrl = (process.env.API_URL || process.env.BACKEND_URL || reqHost || '').replace(/\/$/, '');
  const frontendUrl = (process.env.FRONTEND_URL || backendUrl).replace(/\/$/, '');
  const locationHtml = buildMediaLabelHtml(
    location.name || 'Unknown',
    location.flag,
    backendUrl,
    'height: 14px; width: 20px; border-radius: 2px; vertical-align: middle; margin-top: -2px; margin-right: 8px; object-fit: cover;'
  );
  const eggHtml = buildMediaLabelHtml(
    egg.name || 'Unknown',
    egg.icon,
    backendUrl,
    'height: 18px; width: 18px; vertical-align: middle; margin-top: -2px; margin-right: 8px; object-fit: contain;'
  );

  await sendMailTemplate({
    to: user.email,
    templateKey: 'serverCreated',
    data: {
      username: user.username,
      serverName: created.name,
      serverId: panelServer?.identifier || panelServer?.id || 'Pending',
      cpu: created.limits.cpuPercent,
      ram: created.limits.memoryMb,
      disk: created.limits.diskMb,
      ports: created.limits.allocations,
      databases: created.limits.databases,
      eggHtml,
      locationHtml,
      dashboardUrl: frontendUrl ? `${frontendUrl}/dashboard` : '/dashboard',
    },
  });
}

module.exports = {
  SERVER_LIMIT_KEYS,
  isQueueablePanelError,
  buildPanelPlatformLimits,
  buildResizePayload,
  compensateOrphanPanelServer,
  sendServerCreatedEmail,
};
