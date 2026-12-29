const net = require('net');
const { setCache, deleteCache, publishEvent } = require('../lib/redis');
const { assertSafeExternalUrl } = require('../lib/ssrfGuard');

const PING_INTERVAL_MS = 30 * 1000;
const PING_TTL_SECONDS = 120;
const PING_TIMEOUT_MS = 3000;
const WINGS_DEFAULT_PORT = 8080;

function tcpPing(host, port, timeoutMs = PING_TIMEOUT_MS, signal = null) {
  if (signal?.aborted) return Promise.resolve(-1);
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = net.createConnection({ host, port });
    let settled = false;
    let onAbort = null;

    const finish = (latency) => {
      if (settled) return;
      settled = true;
      if (signal && onAbort) {
        signal.removeEventListener('abort', onAbort);
      }
      socket.destroy();
      resolve(latency);
    };

    if (signal) {
      onAbort = () => finish(-1);
      signal.addEventListener('abort', onAbort, { once: true });
    }

    socket.setTimeout(timeoutMs);
    socket.on('connect', () => finish(Math.max(1, Date.now() - start)));
    socket.on('timeout', () => finish(-1));
    socket.on('error', () => finish(-1));
  });
}

async function fetchLatency(targetUrl, method = 'HEAD', signal = null) {
  if (signal?.aborted) {
    const err = new Error('Aborted');
    err.name = 'AbortError';
    throw err;
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), PING_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  if (signal) {
    signal.addEventListener('abort', onAbort, { once: true });
  }
  const start = Date.now();
  try {
    await fetch(targetUrl, { method, signal: controller.signal, redirect: 'error' });
    return Math.max(1, Date.now() - start);
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener('abort', onAbort);
    }
  }
}

function isTlsCertificateError(err) {
  const code = String(err?.cause?.code || err?.code || '');
  const msg = String(err?.cause?.message || err?.message || '');
  return (
    code.startsWith('ERR_TLS_') ||
    code.startsWith('CERT_') ||
    code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
    code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
    code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
    /certificate|self[- ]signed|altnames/i.test(msg)
  );
}

function isFastNetworkFailure(err) {
  if (err?.name === 'AbortError') return true;
  const code = err?.cause?.code || err?.code || '';
  return (
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'EHOSTUNREACH' ||
    code === 'ENETUNREACH'
  );
}

async function tryHttpProbes(url, signal = null) {
  if (signal?.aborted) return null;
  try {
    return await fetchLatency(url, 'HEAD', signal);
  } catch (headErr) {
    if (isTlsCertificateError(headErr)) {
      return { tlsCertError: true };
    }
    if (signal?.aborted || isFastNetworkFailure(headErr)) {
      return null;
    }
    try {
      return await fetchLatency(url, 'GET', signal);
    } catch (getErr) {
      if (isTlsCertificateError(getErr)) {
        return { tlsCertError: true };
      }
      return null;
    }
  }
}

async function probeHttpWithFallback(targetUrl, host, fallbackPort, signal = null) {
  const probe = await tryHttpProbes(targetUrl, signal);
  if (typeof probe === 'number') return probe;
  if (probe?.tlsCertError && !signal?.aborted) {
    return tcpPing(host, fallbackPort, PING_TIMEOUT_MS, signal);
  }
  return -1;
}

async function probeConcurrently(tasks, controller) {
  try {
    return await Promise.any(
      tasks.map(async (fn) => {
        const latency = await fn();
        if (typeof latency === 'number' && latency >= 0) {
          return latency;
        }
        throw new Error('Probe failed');
      })
    );
  } catch {
    return -1;
  } finally {
    controller.abort();
  }
}

function getConfiguredPanelHost() {
  const rawPanel = String(process.env.PTERO_BASE_URL || '').trim();
  if (!rawPanel) return null;
  try {
    const parsed = new URL(rawPanel);
    return parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase() || null;
  } catch (err) {
    process.stderr.write(`[pingWorker] invalid PTERO_BASE_URL: ${err?.message || err}\n`);
    return null;
  }
}

function getAllowedPingHosts() {
  return String(process.env.PING_ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => h.trim().replace(/^\[|\]$/g, '').toLowerCase())
    .filter(Boolean);
}

async function pingUrl(latencyUrl, { isConfiguredPanel = false } = {}) {
  if (!latencyUrl || typeof latencyUrl !== 'string' || latencyUrl.trim() === '') return null;

  const raw = latencyUrl.trim();
  const hasExplicitScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw);
  const parseTarget = hasExplicitScheme ? raw : `https://${raw}`;
  const panelHost = getConfiguredPanelHost();
  const allowedExactHosts = getAllowedPingHosts();
  if (panelHost && (isConfiguredPanel || process.env.NODE_ENV !== 'production')) {
    allowedExactHosts.push(panelHost);
  }

  let parsed;
  let safeTarget;
  try {
    safeTarget = await assertSafeExternalUrl(parseTarget, {
      allowedProtocols: ['http:', 'https:'],
      allowedExactHosts,
    });
    parsed = safeTarget.url;
  } catch (ssrfErr) {
    process.stderr.write(`[pingWorker] pingUrl blocked for ${raw}: ${ssrfErr?.message || ssrfErr}\n`);
    return -1;
  }

  const host = safeTarget.address;
  const hasExplicitPort = Boolean(parsed.port);
  const explicitPort = parsed.port ? Number(parsed.port) : null;
  const rawHostPort = hasExplicitPort ? `${parsed.hostname}:${explicitPort}` : parsed.hostname;
  const rawPath = `${parsed.pathname || ''}${parsed.search || ''}`;

  if (!hasExplicitScheme) {
    const controller = new AbortController();
    const tcpPort = hasExplicitPort && explicitPort ? explicitPort : WINGS_DEFAULT_PORT;
    const httpsFallbackPort = hasExplicitPort && explicitPort ? explicitPort : 443;
    const httpFallbackPort = hasExplicitPort && explicitPort ? explicitPort : 80;
    return probeConcurrently(
      [
        () => probeHttpWithFallback(`https://${rawHostPort}${rawPath}`, host, httpsFallbackPort, controller.signal),
        () => probeHttpWithFallback(`http://${rawHostPort}${rawPath}`, host, httpFallbackPort, controller.signal),
        () => tcpPing(host, tcpPort, PING_TIMEOUT_MS, controller.signal),
      ],
      controller
    );
  }

  const defaultPort = parsed.protocol === 'https:' ? 443 : 80;
  const primary = await probeHttpWithFallback(parsed.toString(), host, explicitPort || defaultPort);
  if (primary >= 0) return primary;

  if (parsed.protocol === 'https:') {
    const httpFallbackUrl = parsed.toString().replace(/^https:\/\//i, 'http://');
    const httpProbe = await probeHttpWithFallback(httpFallbackUrl, host, explicitPort || 80);
    if (httpProbe >= 0) return httpProbe;
  }

  if (hasExplicitPort && explicitPort) {
    return tcpPing(host, explicitPort);
  }

  return -1;
}

let workerInterval = null;

async function recordUptime(nodeId, isUp) {
  try {
    const UptimeLog = require('../models/UptimeLog');
    const date = new Date().toISOString().split('T')[0];

    await UptimeLog.updateOne(
      { nodeId, date },
      {
        $inc: {
          totalChecks: 1,
          upChecks: isUp ? 1 : 0,
          downChecks: isUp ? 0 : 1,
        },
      },
      { upsert: true }
    );
  } catch (recordErr) {
    process.stderr.write(`[pingWorker] recordUptime failed for ${nodeId}: ${recordErr?.message || recordErr}\n`);
  }
}

async function runPingSweep() {
  try {
    const Location = require('../models/Location');
    const locations = await Location.find({}, { _id: 1, publicId: 1, name: 1, latencyUrl: 1 }).lean();

    const panelTask = (async () => {
      let panelUp = false;
      if (process.env.PTERO_BASE_URL) {
        const panelPing = await pingUrl(process.env.PTERO_BASE_URL, { isConfiguredPanel: true });
        panelUp = panelPing !== -1 && panelPing !== null;
        await setCache('ping:panel', { ping: panelPing, updatedAt: new Date().toISOString() }, PING_TTL_SECONDS);
      }
      await recordUptime('panel', panelUp);
    })();

    const locationTasks = locations.map(async (location) => {
      const ping = await pingUrl(location.latencyUrl);
      const isUp = ping !== -1 && ping !== null;
      const locPubId = location.publicId;
      if (locPubId) {
        await setCache(`ping:${locPubId}`, { ping, updatedAt: new Date().toISOString() }, PING_TTL_SECONDS);
        await recordUptime(locPubId, isUp);
      }
    });

    await Promise.all([panelTask, ...locationTasks]);

    await deleteCache('api:status');
    const statusService = require('../modules/status/status.service');
    const freshStatus = await statusService.getSystemStatus();
    await publishEvent('system:status', { type: 'STATUS_UPDATED', data: freshStatus });
  } catch (sweepErr) {
    process.stderr.write(`[pingWorker] runPingSweep failed: ${sweepErr?.message || sweepErr}\n`);
  }
}

function startPingWorker() {
  if (workerInterval) return;
  runPingSweep();
  workerInterval = setInterval(runPingSweep, PING_INTERVAL_MS);
}

function stopPingWorker() {
  if (workerInterval) {
    clearInterval(workerInterval);
    workerInterval = null;
  }
}

module.exports = { startPingWorker, stopPingWorker, runPingSweep, pingUrl };
