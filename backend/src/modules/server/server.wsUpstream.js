const WebSocket = require('ws');
const clientApi = require('../../services/pterodactylClient');
const { getPanelBaseUrl } = require('../../services/pterodactylHttp');
const { getCache } = require('../../lib/redis');
const { mapClientApiError } = require('./server.runtime.helpers');
const { setCachedPowerState } = require('./server.powerState');
const Server = require('../../models/Server');
const { isBillablePowerState } = require('../billing/billing.pricing');
const { isServerRenewalExpired } = require('../billing/billing.renewal');
const { killServerForExpiredRenewal } = require('../billing/billing.lifecycle');

const MAX_BUFFER_LINES = 100;
const RENEWAL_CHECK_COOLDOWN_MS = 30000;
const CONSOLE_EVENTS = new Set(['console output', 'daemon message', 'install output', 'install started', 'install completed']);

function getPanelOrigin() {
  const base = getPanelBaseUrl();
  if (!base) return '';
  try {
    return new URL(base).origin;
  } catch {
    return '';
  }
}

function checkBillableStatusRenewal(hub, observedState) {
  const now = Date.now();
  if (now - (hub.lastRenewalCheckAt || 0) < RENEWAL_CHECK_COOLDOWN_MS) return;
  hub.lastRenewalCheckAt = now;
  void Server.findOne({ publicId: hub.serverId })
    .select('_id publicId name identifier panelServerId owner billing renewal status suspended')
    .populate('owner', 'publicId')
    .lean()
    .then(async (srv) => {
      if (!srv || !(await isServerRenewalExpired(srv))) return;
      const overrideActive = await getCache(`server:renewal:admin_override:${hub.serverId}`);
      if (overrideActive) return;
      await killServerForExpiredRenewal(srv, srv.owner, {
        source: 'ws_panel_start',
        skipStateCheck: true,
        observedState,
      });
    })
    .catch((err) => {
      process.stderr.write(`[WsHub] Renewal kill check failed for ${hub.serverId}: ${err.message}\n`);
    });
}

async function openUpstream(hub, { isCurrentHub, broadcast, destroyHub }) {
  if (hub.connecting) return;
  hub.connecting = true;
  try {
    const creds = await clientApi.getWebsocketCredentials(hub.identifier);
    if (!isCurrentHub(hub)) return;
    const origin = getPanelOrigin();
    const upstream = new WebSocket(creds.socket, origin ? { headers: { Origin: origin } } : undefined);
    hub.upstream = upstream;

    upstream.on('open', () => {
      if (!isCurrentHub(hub)) {
        upstream.close();
        return;
      }
      upstream.send(JSON.stringify({ event: 'auth', args: [creds.token] }));
    });

    upstream.on('message', (data) => {
      if (!isCurrentHub(hub)) return;
      const rawText = typeof data === 'string' ? data : data.toString();
      let msg = null;
      try {
        msg = JSON.parse(rawText);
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
            if (isCurrentHub(hub) && upstream.readyState === WebSocket.OPEN) {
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
        for (const line of msg.args) hub.logBuffer.push(String(line ?? ''));
        if (hub.logBuffer.length > MAX_BUFFER_LINES) {
          hub.logBuffer = hub.logBuffer.slice(hub.logBuffer.length - MAX_BUFFER_LINES);
        }
      } else if (msg.event === 'status' && msg.args?.[0]) {
        hub.lastStatus = String(msg.args[0]);
        void setCachedPowerState(hub.serverId, hub.lastStatus);
        if (isBillablePowerState(hub.lastStatus)) {
          checkBillableStatusRenewal(hub, hub.lastStatus);
        }
      } else if (msg.event === 'stats' && msg.args?.[0]) {
        hub.lastStats = String(msg.args[0]);
      }

      const requiredPerm = CONSOLE_EVENTS.has(msg.event) ? 'control.console' : null;
      broadcast(hub, rawText, requiredPerm);
    });

    upstream.on('error', () => {
      if (!isCurrentHub(hub)) return;
      hub.connecting = false;
      hub.authed = false;
      broadcast(hub, { event: 'proxy error', args: ['ERR_PANEL_UNREACHABLE'] });
      destroyHub(hub.serverId, hub);
    });

    upstream.on('close', () => {
      if (!isCurrentHub(hub)) return;
      hub.connecting = false;
      hub.authed = false;
      destroyHub(hub.serverId, hub);
    });
  } catch (err) {
    if (!isCurrentHub(hub)) return;
    hub.connecting = false;
    hub.authed = false;
    const mapped = mapClientApiError(err, 'ERR_PANEL_UNREACHABLE');
    broadcast(hub, { event: 'proxy error', args: [mapped.code || 'ERR_PANEL_UNREACHABLE'] });
    destroyHub(hub.serverId, hub);
  }
}

module.exports = {
  openUpstream,
  checkBillableStatusRenewal,
  RENEWAL_CHECK_COOLDOWN_MS,
};
