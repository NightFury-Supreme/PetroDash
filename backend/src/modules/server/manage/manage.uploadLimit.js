const { getCache, setCache } = require('../../../lib/redis');
const { getNode, getServer: getPanelServer } = require('../../../services/pterodactyl');

const BYTES_PER_MB = 1024 * 1024;
const MAX_SAFE_UPLOAD_MB = Math.floor(Number.MAX_SAFE_INTEGER / BYTES_PER_MB);
const NODE_UPLOAD_TTL_SECONDS = 60;
const SERVER_NODE_TTL_SECONDS = 300;

function uploadMbToBytes(uploadMb) {
  const num = Number(uploadMb);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  const safeMb = Math.min(Math.floor(num), MAX_SAFE_UPLOAD_MB);
  return safeMb > 0 ? safeMb * BYTES_PER_MB : null;
}

function serverNodeCacheKey(panelServerId) {
  return `ptero:server-node:${panelServerId}`;
}

function nodeUploadCacheKey(nodeId) {
  return `ptero:node-upload:${nodeId}`;
}

async function resolveNodeAndEmbeddedUpload(panelServerId) {
  const cachedNodeId = await getCache(serverNodeCacheKey(panelServerId));
  if (Number.isInteger(cachedNodeId) && cachedNodeId > 0) {
    return { nodeId: cachedNodeId, embeddedUploadMb: null };
  }

  const panelServer = await getPanelServer(panelServerId);
  const nodeId = Number(panelServer?.attributes?.node);
  if (!Number.isInteger(nodeId) || nodeId <= 0) {
    return { nodeId: null, embeddedUploadMb: null };
  }

  await setCache(serverNodeCacheKey(panelServerId), nodeId, SERVER_NODE_TTL_SECONDS);
  const rawUpload = panelServer?.attributes?.relationships?.node?.attributes?.upload_size;
  if (rawUpload !== undefined && rawUpload !== null) {
    const uploadBytes = uploadMbToBytes(rawUpload);
    await setCache(
      nodeUploadCacheKey(nodeId),
      { uploadSizeMb: uploadBytes !== null ? Number(rawUpload) : null },
      NODE_UPLOAD_TTL_SECONDS
    );
    return { nodeId, embeddedUploadMb: uploadBytes !== null ? Number(rawUpload) : null };
  }

  return { nodeId, embeddedUploadMb: null };
}

async function getServerMaxUploadBytes(server) {
  const panelServerId = Number(server?.panelServerId);
  if (!Number.isInteger(panelServerId) || panelServerId <= 0) {
    return null;
  }

  try {
    const { nodeId, embeddedUploadMb } = await resolveNodeAndEmbeddedUpload(panelServerId);
    if (!nodeId) {
      return null;
    }
    if (embeddedUploadMb !== null) {
      return uploadMbToBytes(embeddedUploadMb);
    }

    const cached = await getCache(nodeUploadCacheKey(nodeId));
    if (cached && typeof cached === 'object' && 'uploadSizeMb' in cached) {
      return uploadMbToBytes(cached.uploadSizeMb);
    }

    const nodeAttrs = await getNode(nodeId);
    const rawUpload = nodeAttrs?.upload_size;
    const uploadBytes = uploadMbToBytes(rawUpload);
    await setCache(
      nodeUploadCacheKey(nodeId),
      { uploadSizeMb: uploadBytes !== null ? Number(rawUpload) : null },
      NODE_UPLOAD_TTL_SECONDS
    );
    return uploadBytes;
  } catch (err) {
    process.stderr.write(
      `[ServerUpload] Failed to read node upload limit: ${err?.response?.status || ''} ${err?.message || err}\n`
    );
    return null;
  }
}

module.exports = {
  BYTES_PER_MB,
  MAX_SAFE_UPLOAD_MB,
  NODE_UPLOAD_TTL_SECONDS,
  SERVER_NODE_TTL_SECONDS,
  uploadMbToBytes,
  getServerMaxUploadBytes,
};
