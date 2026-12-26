const WebSocket = require('ws');
const clientApi = require('../../services/pterodactylClient');
const { getPanelBaseUrl } = require('../../services/pterodactylHttp');
const { subscribeChannel } = require('../../lib/redis');
const { mapClientApiError } = require('./server.runtime.helpers');
const { hasPermission } = require('./server.permissions');
const { setCachedPowerState } = require('./server.powerState');
const Server = require('../../models/Server');
const { isBillablePowerState } = require('../billing/billing.pricing');
const { isServerRenewalExpired } = require('../billing/billing.renewal');
const { killServerForExpiredRenewal } = require('../billing/billing.lifecycle');

const MAX_BUFFER_LINES = 100;
const IDLE_CLOSE_MS = 10000;
const CONSOLE_EVENTS = new Set(['console output', 'daemon message', 'install output', 'install started', 'install completed']);
const REVOCATION_CHANNEL = 'ws:subuser:revoked';

const hubs = new Map();
let revocationUnsub = null;

function ensureRevocationSubscription() {
  if (revocationUnsub) return;
  revocationUnsub = subscribeChannel(REVOCATION_CHANNEL, (payload) => {
    const data = typeof payload === 'string' ? (() => {
      try {
        return JSON.parse(payload);
      } catch {
        return null;
      }
    })() : payload;
    if (!data?.serverId || !data?.subuserUuid) return;
    disconnectSubuserClientsLocal(data.serverId, data.subuserUuid);
  });
}

function getPanelOrigin() {
  const base = getPanelBaseUrl();
  if (!base) return '';
  try {
    return new URL(base).origin;
  } catch {
    return '';
  }
}

function broadcast(hub, payload, requiredPermission = null) {
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
  for (const client of hub.clients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (!client.access) continue;
    if (requiredPermission && !hasPermission(client.access, requiredPermission)) continue;
    client.ws.send(raw);
  }
}

function sendJson(ws, event, args) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ event, args }));
  }
}

function destroyHub(serverId) {
  const hub = hubs.get(serverId);
  if (!hub) return;
  hubs.delete(serverId);
  if (hub.idleTimer) {
    clearTimeout(hub.idleTimer);
    hub.idleTimer = null;
  }
  if (hub.upstream) {
    hub.upstream.removeAllListeners();
    hub.upstream.close();
    hub.upstream = null;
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
  if (hub.lastStatus) {
    sendJson(client.ws, 'status', [hub.lastStatus]);
  }
  if (hub.lastStats) {
    sendJson(client.ws, 'stats', [hub.lastStats]);
  }
  if (hub.logBuffer.length > 0 && hasPermission(client.access, 'control.console')) {
    sendJson(client.ws, 'console output', hub.logBuffer);
  }
}

async function openUpstream(hub) {
  if (hub.connecting) return;
  hub.connecting = true;
  try {
    const creds = await clientApi.getWebsocketCredentials(hub.identifier);
    if (!hubs.has(hub.serverId)) return;
    const origin = getPanelOrigin();
    const upstream = new WebSocket(creds.socket, origin ? { headers: { Origin: origin } } : undefined);
    hub.upstream = upstream;

    upstream.on('open', () => {
      upstream.send(JSON.stringify({ event: 'auth', args: [creds.token] }));
    });

    upstream.on('message', (data) => {
      let msg = null;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (!msg?.event) return;

      if (msg.event === 'auth success') {
        hub.connecting = false;
        hub.authed = true;
        upstream.send(JSON.stringify({ event: 'send logs', args: [null] }));
        upstream.send(JSON.stringify({ event: 'send stats', args: [null] }));
        broadcast(hub, { event: 'auth success', args: [] });
        return;
      }

      if (msg.event === 'token expiring') {
        clientApi
          .getWebsocketCredentials(hub.identifier)
          .then((next) => {
            if (upstream.readyState === WebSocket.OPEN) {
              upstream.send(JSON.stringify({ event: 'auth', args: [next.token] }));
            }
          })
          .catch((err) => {
            process.stderr.write(`[WsHub] Token refresh failed for ${hub.serverId}: ${err?.message || err}\n`);
            upstream.close();
          });
        return;
      }

      if (msg.event === 'console output' && Array.isArray(msg.args)) {
        for (const line of msg.args) {
          hub.logBuffer.push(String(line ?? ''));
        }
        if (hub.logBuffer.length > MAX_BUFFER_LINES) {
          hub.logBuffer = hub.logBuffer.slice(hub.logBuffer.length - MAX_BUFFER_LINES);
        }
      } else if (msg.event === 'status' && msg.args?.[0]) {
        hub.lastStatus = String(msg.args[0]);
        void setCachedPowerState(hub.serverId, hub.lastStatus);
        if (isBillablePowerState(hub.lastStatus)) {
          const observedState = hub.lastStatus;
          void Server.findOne({ publicId: hub.serverId })
            .select('_id publicId name identifier panelServerId owner billing renewal status suspended')
            .populate('owner', 'publicId')
            .lean()
            .then(async (srv) => {
              if (srv && await isServerRenewalExpired(srv)) {
                await killServerForExpiredRenewal(srv, srv.owner, {
                  source: 'ws_panel_start',
                  skipStateCheck: true,
                  observedState,
                });
              }
            })
            .catch((err) => {
              process.stderr.write(`[WsHub] Renewal kill check failed for ${hub.serverId}: ${err.message}\n`);
            });
        }
      } else if (msg.event === 'stats' && msg.args?.[0]) {
        hub.lastStats = String(msg.args[0]);
      }

      const requiredPerm = CONSOLE_EVENTS.has(msg.event) ? 'control.console' : null;
      broadcast(hub, data.toString(), requiredPerm);
    });

    upstream.on('error', () => {
      hub.connecting = false;
      hub.authed = false;
      broadcast(hub, { event: 'proxy error', args: ['ERR_PANEL_UNREACHABLE'] });
      destroyHub(hub.serverId);
    });

    upstream.on('close', () => {
      hub.connecting = false;
      hub.authed = false;
      destroyHub(hub.serverId);
    });
  } catch (err) {
    hub.connecting = false;
    hub.authed = false;
    const mapped = mapClientApiError(err, 'ERR_PANEL_UNREACHABLE');
    broadcast(hub, { event: 'proxy error', args: [mapped.code || 'ERR_PANEL_UNREACHABLE'] });
    destroyHub(hub.serverId);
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
      idleTimer: null,
    };
    hubs.set(serverId, hub);
  }
  if (hub.idleTimer) {
    clearTimeout(hub.idleTimer);
    hub.idleTimer = null;
  }
  hub.clients.add(client);
  if (hub.authed) {
    replaySnapshot(hub, client);
  } else if (!hub.connecting && !hub.upstream) {
    void openUpstream(hub);
  }
  return hub;
}

function detachClient(hub, client) {
  if (!hub) return;
  hub.clients.delete(client);
  if (hub.clients.size === 0 && !hub.idleTimer && hubs.has(hub.serverId)) {
    hub.idleTimer = setTimeout(() => {
      if (hub.clients.size === 0) {
        destroyHub(hub.serverId);
      }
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
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.close(4003, 'permissions changed');
      }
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
  for (const serverId of [...hubs.keys()]) {
    destroyHub(serverId);
  }
  if (revocationUnsub) {
    const unsub = revocationUnsub;
    revocationUnsub = null;
    if (typeof unsub === 'function') {
      Promise.resolve(unsub()).catch((err) => {
        process.stderr.write(`[WsHub] Unsubscribe failed: ${err?.message || err}\n`);
      });
    }
  }
}

module.exports = {
  attachClient,
  detachClient,
  disconnectSubuserClients,
  sendUpstream,
  sendJson,
  shutdownAllHubs,
};
