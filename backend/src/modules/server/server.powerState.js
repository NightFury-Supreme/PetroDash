const clientApi = require('../../services/pterodactylClient');
const { getCacheMany, setCache } = require('../../lib/redis');

const POWER_CACHE_TTL_SECONDS = 15;
const WS_POWER_CACHE_TTL_SECONDS = 60;
const TRANSIENT_POWER_TTL_SECONDS = 15;
const CONCURRENCY_LIMIT = 4;

const SIGNAL_POWER_MAP = {
  start: 'starting',
  stop: 'stopping',
  kill: 'stopping',
  restart: 'restarting',
};

const VALID_POWER_STATES = new Set(['running', 'starting', 'stopping', 'restarting', 'offline']);
const NON_RUNTIME_STATUSES = new Set(['queued', 'creating', 'reinstalling', 'suspended', 'error', 'deleting']);

function powerCacheKey(publicId) {
  return `server:power:${publicId}`;
}

function normalizePowerState(raw) {
  const value = String(raw || '').trim().toLowerCase();
  return VALID_POWER_STATES.has(value) ? value : null;
}

async function setCachedPowerState(publicId, rawState, ttl = WS_POWER_CACHE_TTL_SECONDS) {
  const state = normalizePowerState(rawState);
  if (!publicId || !state) return;
  try {
    await setCache(powerCacheKey(publicId), state, ttl);
  } catch (err) {
    console.warn('[PowerState] Cache write failed:', err?.message || err);
  }
}

async function setTransientPowerState(publicId, signal) {
  const nextState = SIGNAL_POWER_MAP[String(signal || '').toLowerCase()];
  if (!nextState) return;
  await setCachedPowerState(publicId, nextState, TRANSIENT_POWER_TTL_SECONDS);
}

async function getCachedPowerStatesMap(servers = []) {
  const result = new Map();
  if (!Array.isArray(servers) || servers.length === 0) return result;

  const eligible = servers.filter((s) => {
    const status = String(s?.status || '').toLowerCase();
    return Boolean(
      s?.publicId &&
      s?.identifier &&
      !s?.suspended &&
      !s?.unreachable &&
      !NON_RUNTIME_STATUSES.has(status)
    );
  });

  if (eligible.length === 0) return result;

  const keys = eligible.flatMap((s) => [powerCacheKey(s.publicId), `server:runtime:${s.publicId}`]);
  const cachedValues = await getCacheMany(keys);
  const misses = [];

  for (let i = 0; i < eligible.length; i += 1) {
    const srv = eligible[i];
    const resolved = normalizePowerState(cachedValues[i * 2]) || normalizePowerState(cachedValues[i * 2 + 1]?.currentState);
    if (resolved) result.set(srv.publicId, resolved);
    else misses.push(srv);
  }

  if (misses.length === 0 || !clientApi.isClientApiConfigured()) return result;

  for (let i = 0; i < misses.length; i += CONCURRENCY_LIMIT) {
    const batch = misses.slice(i, i + CONCURRENCY_LIMIT);
    await Promise.all(
      batch.map(async (srv) => {
        try {
          const stats = await clientApi.getServerResources(srv.identifier);
          const state = normalizePowerState(stats?.currentState);
          if (state) {
            result.set(srv.publicId, state);
            await setCache(powerCacheKey(srv.publicId), state, POWER_CACHE_TTL_SECONDS);
          }
        } catch (err) {
          console.warn(`[PowerState] Live fetch failed for ${srv.publicId}:`, err?.message || err);
        }
      })
    );
  }

  return result;
}

async function attachPowerStates(items = []) {
  if (!Array.isArray(items) || items.length === 0) return items;
  const map = await getCachedPowerStatesMap(
    items.map((item) => ({
      publicId: item.publicId || item.id,
      identifier: item.identifier,
      status: item.status,
      suspended: item.suspended,
      unreachable: item.unreachable,
    }))
  );
  return items.map((item) => {
    const id = item.publicId || item.id;
    return { ...item, powerState: map.get(id) || null };
  });
}

module.exports = {
  powerCacheKey,
  normalizePowerState,
  setCachedPowerState,
  setTransientPowerState,
  getCachedPowerStatesMap,
  attachPowerStates,
};
