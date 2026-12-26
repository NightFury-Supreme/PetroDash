const fs = require('fs').promises;
const path = require('path');

const STATE_DIR = process.env.UPDATER_STATE_DIR
  ? path.resolve(process.env.UPDATER_STATE_DIR)
  : path.join(process.cwd(), 'updater-data');
const WORKER_FILE = path.join(STATE_DIR, 'worker.json');
const REQUEST_FILE = path.join(STATE_DIR, 'request.json');
const PROCESSING_FILE = path.join(STATE_DIR, 'processing.json');
const STATUS_FILE = path.join(STATE_DIR, 'status.json');

const WORKER_STALE_MS = 45 * 1000;
const RUNNING_STALE_MS = 15 * 60 * 1000;
const ACTIVE_STATUSES = new Set(['queued', 'running']);

async function readJson(filePath) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    if (!raw.trim()) return null;
    return JSON.parse(raw);
  } catch (err) {
    if (err.code !== 'ENOENT' && !(err instanceof SyntaxError)) {
      process.stderr.write(`[updates.state] failed to read ${path.basename(filePath)}: ${err.message}\n`);
    }
    return null;
  }
}

async function ensureStateDir() {
  await fs.mkdir(STATE_DIR, { recursive: true });
}

async function writeRequestFile(request) {
  await ensureStateDir();
  await fs.writeFile(REQUEST_FILE, JSON.stringify(request, null, 2), {
    flag: 'wx',
    mode: 0o644,
  });
}

function normalizeRequest(request) {
  if (!request || typeof request !== 'object') return null;
  return {
    id: request.id || null,
    targetVersion: request.targetVersion || null,
    fromVersion: request.fromVersion || null,
    source: request.source || 'manual',
    requestedBy: request.requestedBy || null,
    requestedAt: request.requestedAt || null,
  };
}

function normalizeRawStatus(raw) {
  if (!raw || typeof raw !== 'object' || !raw.status) return null;
  const progress = Number(raw.progress);
  return {
    status: String(raw.status),
    step: raw.step ? String(raw.step) : 'idle',
    progress: Number.isFinite(progress) ? progress : 0,
    message: typeof raw.message === 'string' ? raw.message : '',
    requestId: raw.requestId || null,
    targetVersion: raw.targetVersion || null,
    fromVersion: raw.fromVersion || null,
    source: raw.source || null,
    requestedBy: raw.requestedBy || null,
    requestedAt: raw.requestedAt || null,
    startedAt: raw.startedAt || null,
    finishedAt: raw.finishedAt || null,
    updatedAt: raw.updatedAt || null,
    error: typeof raw.error === 'string' && raw.error ? raw.error : null,
    logTail: typeof raw.logTail === 'string' && raw.logTail ? raw.logTail : null,
  };
}

function idleUpdate() {
  return {
    status: 'idle',
    step: 'idle',
    progress: 0,
    message: '',
    requestId: null,
    targetVersion: null,
    fromVersion: null,
    source: null,
    requestedBy: null,
    requestedAt: null,
    startedAt: null,
    finishedAt: null,
    updatedAt: null,
    error: null,
    logTail: null,
  };
}

function queuedUpdate(request) {
  return {
    ...idleUpdate(),
    status: 'queued',
    step: 'queued',
    progress: 5,
    message: 'Update request queued',
    requestId: request.id,
    targetVersion: request.targetVersion,
    fromVersion: request.fromVersion,
    source: request.source,
    requestedBy: request.requestedBy,
    requestedAt: request.requestedAt,
    updatedAt: request.requestedAt,
  };
}

function processingUpdate(processing, raw) {
  const isRunningForCurrent = raw && raw.status === 'running' && raw.requestId === processing.id;
  if (isRunningForCurrent) return raw;
  if (raw && raw.status === 'running' && !raw.requestId) return raw;
  return {
    ...idleUpdate(),
    status: 'running',
    step: 'applying',
    progress: 10,
    message: 'Applying update...',
    requestId: processing.id,
    targetVersion: processing.targetVersion,
    fromVersion: processing.fromVersion,
    source: processing.source,
    requestedBy: processing.requestedBy,
    requestedAt: processing.requestedAt,
    startedAt: processing.requestedAt,
    updatedAt: processing.requestedAt,
  };
}

async function getWorkerStatus() {
  const worker = await readJson(WORKER_FILE);
  if (!worker) {
    return { online: false, lastSeenAt: null, pid: null, hostname: null };
  }
  const lastSeenMs = worker.lastSeenAt ? Date.parse(worker.lastSeenAt) : NaN;
  const online = Number.isFinite(lastSeenMs) && Date.now() - lastSeenMs <= WORKER_STALE_MS;
  return {
    online,
    lastSeenAt: worker.lastSeenAt || null,
    pid: worker.pid || null,
    hostname: worker.hostname || null,
  };
}

async function getWorkerAndState() {
  const [rawWorker, rawRequest, rawProcessing, rawStatus] = await Promise.all([
    readJson(WORKER_FILE),
    readJson(REQUEST_FILE),
    readJson(PROCESSING_FILE),
    readJson(STATUS_FILE),
  ]);

  let worker = { online: false, lastSeenAt: null, pid: null, hostname: null };
  if (rawWorker) {
    const lastSeenMs = rawWorker.lastSeenAt ? Date.parse(rawWorker.lastSeenAt) : NaN;
    worker = {
      online: Number.isFinite(lastSeenMs) && Date.now() - lastSeenMs <= WORKER_STALE_MS,
      lastSeenAt: rawWorker.lastSeenAt || null,
      pid: rawWorker.pid || null,
      hostname: rawWorker.hostname || null,
    };
  }

  const request = normalizeRequest(rawRequest);
  const processing = normalizeRequest(rawProcessing);
  const raw = normalizeRawStatus(rawStatus);

  let update;
  if (request) {
    update = queuedUpdate(request);
  } else if (raw && raw.status === 'running' && (!processing || raw.requestId === processing.id || !raw.requestId)) {
    update = raw;
  } else if (processing) {
    update = processingUpdate(processing, raw);
  } else if (raw) {
    update = raw;
  } else {
    update = idleUpdate();
  }

  return {
    worker,
    pendingRequest: request,
    processingRequest: processing,
    update,
  };
}

async function hasBlockingUpdate() {
  const [request, processing, raw] = await Promise.all([
    readJson(REQUEST_FILE),
    readJson(PROCESSING_FILE),
    readJson(STATUS_FILE),
  ]);
  if (request || processing) return true;
  if (raw && raw.status === 'running') {
    const updatedMs = Date.parse(raw.updatedAt || raw.startedAt || '');
    return !Number.isFinite(updatedMs) || Date.now() - updatedMs < RUNNING_STALE_MS;
  }
  return false;
}

module.exports = {
  STATE_DIR,
  WORKER_FILE,
  REQUEST_FILE,
  PROCESSING_FILE,
  STATUS_FILE,
  ACTIVE_STATUSES,
  WORKER_STALE_MS,
  writeRequestFile,
  getWorkerStatus,
  getWorkerAndState,
  hasBlockingUpdate,
};
