const axios = require('axios');
const crypto = require('crypto');
const fs = require('fs').promises;
const path = require('path');
const Settings = require('../../../models/Settings');
const { getCache, setCache, acquireLock, releaseLock } = require('../../../lib/redis');
const { clearSettingsCache } = require('../../../lib/settings');
const { writeAudit } = require('../../../middleware/audit');
const AppError = require('../../../utils/AppError');
const state = require('./updates.state');

const GITHUB_REPO = 'NightFury-Supreme/PetroDash';
const GITHUB_API_BASE = 'https://api.github.com';
const RELEASE_CACHE_KEY = 'admin:system:updates:release';
const RELEASE_CACHE_TTL = 300;
const CHECK_INTERVAL_HOURS = 6;
const VERSION_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

function parseVersion(version) {
  const clean = String(version || '').trim().replace(/^v/i, '');
  const [corePart, prePart = ''] = clean.split('-', 2);
  const core = corePart.split('.').map((p) => {
    const n = Number(p);
    return Number.isFinite(n) ? n : 0;
  });
  const pre = prePart
    ? prePart.split('.').map((seg) => (/^\d+$/.test(seg) ? Number(seg) : seg))
    : null;
  return { core, pre };
}

function compareVersions(version1, version2) {
  const a = parseVersion(version1);
  const b = parseVersion(version2);

  for (let i = 0; i < Math.max(a.core.length, b.core.length); i++) {
    const v1part = a.core[i] || 0;
    const v2part = b.core[i] || 0;
    if (v1part > v2part) return 1;
    if (v1part < v2part) return -1;
  }

  if (!a.pre && !b.pre) return 0;
  if (!a.pre && b.pre) return 1;
  if (a.pre && !b.pre) return -1;

  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    if (i >= a.pre.length) return -1;
    if (i >= b.pre.length) return 1;
    const x = a.pre[i];
    const y = b.pre[i];
    if (x === y) continue;
    const xNum = typeof x === 'number';
    const yNum = typeof y === 'number';
    if (xNum && yNum) return x > y ? 1 : -1;
    if (xNum && !yNum) return -1;
    if (!xNum && yNum) return 1;
    return String(x).localeCompare(String(y));
  }

  return 0;
}

function normalizeVersion(value) {
  return String(value || '').trim().replace(/^v/i, '');
}

async function getCurrentVersion() {
  const packageJsonPath = path.join(__dirname, '../../../../package.json');
  const packageJson = JSON.parse(await fs.readFile(packageJsonPath, 'utf8'));
  return packageJson.version;
}

async function getReleaseInfo({ force = false } = {}) {
  if (!force) {
    const cached = await getCache(RELEASE_CACHE_KEY);
    if (cached) return cached;
  }

  const response = await axios.get(`${GITHUB_API_BASE}/repos/${GITHUB_REPO}/releases/latest`, {
    headers: { 'User-Agent': 'PetroDash-Admin', Accept: 'application/vnd.github+json' },
    timeout: 10000,
  });
  const latestRelease = response.data || {};
  const releaseInfo = {
    latestVersion: normalizeVersion(latestRelease.tag_name),
    releaseNotes: latestRelease.body || '',
    publishedAt: latestRelease.published_at || null,
    releaseUrl: latestRelease.html_url || '',
  };
  if (!releaseInfo.latestVersion) {
    throw AppError.serviceUnavailable('Latest release information is unavailable', 'ERR_UPDATES_CHECK_FAILED');
  }
  await setCache(RELEASE_CACHE_KEY, releaseInfo, RELEASE_CACHE_TTL);
  return releaseInfo;
}

async function checkUpdates({ force = false } = {}) {
  const currentVersion = await getCurrentVersion();
  const release = await getReleaseInfo({ force });

  return {
    currentVersion,
    latestVersion: release.latestVersion,
    isUpdateAvailable: compareVersions(release.latestVersion, currentVersion) > 0,
    releaseNotes: release.releaseNotes,
    publishedAt: release.publishedAt,
    releaseUrl: release.releaseUrl,
    checkedAt: new Date().toISOString(),
  };
}

async function getSettingsDoc() {
  let doc = await Settings.findOne({});
  if (!doc) {
    doc = await Settings.create({});
  }
  return doc;
}

function formatUpdateSettings(updates = {}) {
  return {
    autoUpdateEnabled: Boolean(updates.autoUpdateEnabled),
    lastCheckAt: updates.lastCheckAt ? new Date(updates.lastCheckAt).toISOString() : null,
    lastAutoUpdateAt: updates.lastAutoUpdateAt
      ? new Date(updates.lastAutoUpdateAt).toISOString()
      : null,
    lastAutoUpdateVersion: updates.lastAutoUpdateVersion || '',
  };
}

async function getUpdateSettings() {
  const doc = await getSettingsDoc();
  return formatUpdateSettings(doc.updates || {});
}

async function updateUpdateSettings(data, req) {
  const lockKey = 'admin:settings:lock';
  const lockToken = await acquireLock(lockKey, 5000);
  if (!lockToken) {
    throw AppError.conflict('Operation already in progress', 'ERR_OPERATION_IN_PROGRESS');
  }

  try {
    const doc = await getSettingsDoc();
    const prev = formatUpdateSettings(doc.updates || {});
    const next = { ...prev };
    const changes = {};

    if (data.autoUpdateEnabled !== undefined) {
      next.autoUpdateEnabled = Boolean(data.autoUpdateEnabled);
    }

    if (prev.autoUpdateEnabled !== next.autoUpdateEnabled) {
      changes.autoUpdateEnabled = { old: prev.autoUpdateEnabled, new: next.autoUpdateEnabled };
    }

    doc.set('updates.autoUpdateEnabled', next.autoUpdateEnabled);
    doc.markModified('updates');
    await doc.save();
    await Settings.collection.updateOne(
      { _id: doc._id, 'updates.checkIntervalHours': { $exists: true } },
      { $unset: { 'updates.checkIntervalHours': '' } }
    );
    await clearSettingsCache();

    await writeAudit(req, 'admin.settings.update.updates', 'settings', 'updates', { changes });
    return formatUpdateSettings(doc.updates || {});
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

async function applyUpdate({ targetVersion, source = 'manual', requestedBy = 'admin', req = null } = {}) {
  const currentVersion = await getCurrentVersion();
  let target = normalizeVersion(targetVersion);

  if (!target) {
    const release = await getReleaseInfo({ force: false });
    target = release.latestVersion;
  }

  if (!target || !VERSION_REGEX.test(target)) {
    throw AppError.badRequest('Invalid target version', 'ERR_UPDATE_INVALID_VERSION');
  }
  if (compareVersions(target, currentVersion) <= 0) {
    throw AppError.badRequest('PteroDash is already running this version', 'ERR_UPDATE_NOT_NEEDED');
  }

  const worker = await state.getWorkerStatus();
  if (!worker.online) {
    throw AppError.serviceUnavailable(
      'The host updater service is offline. Install or restart it on the Docker host.',
      'ERR_UPDATE_WORKER_UNAVAILABLE'
    );
  }

  if (await state.hasBlockingUpdate()) {
    throw AppError.conflict('An update is already in progress', 'ERR_UPDATE_IN_PROGRESS');
  }

  const request = {
    id: crypto.randomUUID(),
    targetVersion: target,
    fromVersion: currentVersion,
    source,
    requestedBy: requestedBy || 'admin',
    requestedAt: new Date().toISOString(),
  };

  try {
    await state.writeRequestFile(request);
  } catch (err) {
    if (err.code === 'EEXIST') {
      throw AppError.conflict('An update is already in progress', 'ERR_UPDATE_IN_PROGRESS');
    }
    process.stderr.write(`[admin.updates] failed to write update request: ${err.message}\n`);
    throw AppError.serviceUnavailable(
      'The backend cannot write to the shared updater directory. Restart the host updater service on the Docker host.',
      'ERR_UPDATE_STATE_DIR_UNWRITABLE'
    );
  }

  if (req) {
    await writeAudit(req, 'admin.updates.apply', 'updates', target, {
      source,
      targetVersion: target,
      fromVersion: currentVersion,
    });
  }

  return { queued: true, request };
}

async function markCheck({ checkedAt = new Date() } = {}) {
  await Settings.findOneAndUpdate(
    {},
    { $set: { 'updates.lastCheckAt': checkedAt } },
    { upsert: true }
  );
  await clearSettingsCache();
}

async function markAutoCheck({ checkedAt = new Date(), queuedVersion = null } = {}) {
  const fields = { 'updates.lastCheckAt': checkedAt };
  if (queuedVersion) {
    fields['updates.lastAutoUpdateAt'] = checkedAt;
    fields['updates.lastAutoUpdateVersion'] = queuedVersion;
  }
  await Settings.findOneAndUpdate({}, { $set: fields }, { upsert: true });
  await clearSettingsCache();
}

async function getUpdateStatus() {
  const currentVersion = await getCurrentVersion();
  const [stateData, settings] = await Promise.all([state.getWorkerAndState(), getUpdateSettings()]);
  return {
    ...stateData,
    currentVersion,
    settings,
  };
}

module.exports = {
  checkUpdates,
  getUpdateSettings,
  updateUpdateSettings,
  getUpdateStatus,
  applyUpdate,
  markCheck,
  markAutoCheck,
  CHECK_INTERVAL_HOURS,
  getCurrentVersion,
  parseVersion,
  compareVersions,
};
