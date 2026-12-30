const WebSocket = require('ws');
const { subscribeChannel } = require('../../lib/redis');
const { parsePositiveIntEnv } = require('../../lib/sseRegistry');
const { hasPermission } = require('./server.permissions');
const { openUpstream } = require('./server.wsUpstream');

const IDLE_CLOSE_MS = 10000;
const WS_MAX_BUFFERED_BYTES = Math.max(64 * 1024, parsePositiveIntEnv(process.env.WS_MAX_BUFFERED_BYTES, 1024 * 1024));
const REVOCATION_CHANNEL = 'ws:subuser:revoked';

const hubs = new Map();
let revocationUnsubFn = null;
let revocationSubPromise = null;
let wsHubShuttingDown = false;

function enableWsHub() {
  wsHubShuttingDown = false;
}

function ensureRevocationSubscription() {
  if (wsHubShuttingDown || revocationUnsubFn || revocationSubPromise) return;
  revocationSubPromise = subscribeChannel(REVOCATION_CHANNEL, (payload) => {
    let data = payload;
    if (typeof payload === 'string') {
      try {
        data = JSON.parse(payload);
      } catch {
        return;
      }
    }
    if (!data?.serverId || !data?.subuserUuid) return;
    disconnectSubuserClientsLocal(data.serverId, data.subuserUuid);
  })
    .then((unsub) => {
      revocationSubPromise = null;
      if (wsHubShuttingDown) {
        if (typeof unsub === 'function') {
          Promise.resolve(unsub()).catch((err) => {
            process.stderr.write(`[WsHub] Late unsubscribe failed: ${err?.message || err}\n`);
          });
        }
        return;
      }
      revocationUnsubFn = typeof unsub === 'function' ? unsub : null;
    })
    .catch((err) => {
      revocationSubPromise = null;
      process.stderr.write(`[WsHub] Revocation subscribe failed: ${err?.message || err}\n`);
    });
}

function broadcast(hub, payload, requiredPermission = null) {
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const slowClients = [];
  for (const client of hub.clients) {
    if (client.ws.readyState !== WebSocket.OPEN || !client.access) continue;
    if (requiredPermission && !hasPermission(client.access, requiredPermission)) continue;
    if (client.ws.bufferedAmount > WS_MAX_BUFFERED_BYTES) {
      slowClients.push(client);
      continue;
    }
    client.ws.send(raw, (err) => {
      if (err) detachClient(hub, client);
    });
  }
  for (const slowClient of slowClients) {
    const extremeOverflow = slowClient.ws.bufferedAmount > WS_MAX_BUFFERED_BYTES * 2;
    try {
      if (extremeOverflow && typeof slowClient.ws.terminate === 'function') {
        slowClient.ws.terminate();
      } else {
        slowClient.ws.close(1008, 'slow consumer');
      }
    } catch {
      if (typeof slowClient.ws.terminate === 'function') {
        slowClient.ws.terminate();
      }
    }
    detachClient(hub, slowClient);
  }
}

function sendJson(ws, event, args) {
  if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount <= WS_MAX_BUFFERED_BYTES) {
    ws.send(JSON.stringify({ event, args }));
  }
}

function destroyHub(serverId, expectedHub = null) {
  const hub = hubs.get(serverId);
  if (!hub || (expectedHub && hub !== expectedHub)) return;
  hubs.delete(serverId);
  if (hub.idleTimer) {
    clearTimeout(hub.idleTimer);
    hub.idleTimer = null;
  }
  if (hub.upstream) {
    const upstream = hub.upstream;
    hub.upstream = null;
    upstream.removeAllListeners();
    upstream.on('error', (err) => {
      if (err?.message !== 'WebSocket was closed before the connection was established') {
        process.stderr.write(`[WsHub] Upstream close error for ${serverId}: ${err?.message || err}\n`);
      }
    });
    if (upstream.readyState === WebSocket.OPEN) {
      upstream.close();
    } else if (typeof upstream.terminate === 'function') {
      upstream.terminate();
    }
  }
  for (const client of hub.clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.close(1011, 'upstream closed');
    }
  }
  hub.clients.clear();
}

function replaySnapshot(hub, client) {
  if (!hub.authed) return;
  sendJson(client.ws, 'auth success', []);
  if (hub.lastStatus) sendJson(client.ws, 'status', [hub.lastStatus]);
  if (hub.lastStats) sendJson(client.ws, 'stats', [hub.lastStats]);
  if (hub.logBuffer.length > 0 && hasPermission(client.access, 'control.console')) {
    sendJson(client.ws, 'console output', hub.logBuffer);
  }
}

function attachClient(serverId, identifier, client) {
  ensureRevocationSubscription();
  let hub = hubs.get(serverId);
  if (!hub) {
    hub = {
      serverId,
      identifier,
      upstream: null,
      connecting: false,
      authed: false,
      clients: new Set(),
      logBuffer: [],
      lastStatus: null,
      lastStats: null,
      lastRenewalCheckAt: 0,
      idleTimer: null,
    };
    hubs.set(serverId, hub);
  }
  if (hub.idleTimer) {
    clearTimeout(hub.idleTimer);
    hub.idleTimer = null;
  }
  hub.clients.add(client);
  if (hub.authed) replaySnapshot(hub, client);
  else if (!hub.connecting && !hub.upstream) {
    void openUpstream(hub, {
      isCurrentHub: (target) => hubs.get(target.serverId) === target,
      broadcast,
      destroyHub,
    });
  }
  return hub;
}

function detachClient(hub, client) {
  if (!hub) return;
  hub.clients.delete(client);
  if (hub.clients.size === 0 && !hub.idleTimer && hubs.has(hub.serverId)) {
    hub.idleTimer = setTimeout(() => {
      if (hub.clients.size === 0) destroyHub(hub.serverId);
    }, IDLE_CLOSE_MS);
    hub.idleTimer.unref();
  }
}

function disconnectSubuserClientsLocal(serverId, subuserUuid) {
  const hub = hubs.get(serverId);
  if (!hub || !subuserUuid) return;
  for (const client of [...hub.clients]) {
    if (client.access?.subuserUuid === subuserUuid) {
      client.access = null;
      if (client.ws.readyState === WebSocket.OPEN) client.ws.close(4003, 'permissions changed');
      detachClient(hub, client);
    }
  }
}

function disconnectSubuserClients(serverId, subuserUuid) {
  disconnectSubuserClientsLocal(serverId, subuserUuid);
}

function sendUpstream(hub, event, args) {
  if (hub?.upstream && hub.upstream.readyState === WebSocket.OPEN && hub.authed) {
    hub.upstream.send(JSON.stringify({ event, args }));
    return true;
  }
  return false;
}

function shutdownAllHubs() {
  wsHubShuttingDown = true;
  for (const serverId of [...hubs.keys()]) destroyHub(serverId);
  if (revocationUnsubFn) {
    const unsub = revocationUnsubFn;
    revocationUnsubFn = null;
    Promise.resolve(unsub()).catch((err) => {
      process.stderr.write(`[WsHub] Unsubscribe failed: ${err?.message || err}\n`);
    });
  }
}

module.exports = {
  enableWsHub,
  attachClient,
  detachClient,
  disconnectSubuserClients,
  sendUpstream,
  sendJson,
  broadcast,
  shutdownAllHubs,
  WS_MAX_BUFFERED_BYTES,
  _getRevocationState: () => ({
    hasUnsubFn: Boolean(revocationUnsubFn),
    hasPending: Boolean(revocationSubPromise),
    shuttingDown: wsHubShuttingDown,
  }),
};
