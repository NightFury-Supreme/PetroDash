const {
  assertClientApiConfigured,
  assertValidIdentifier,
  assertSafeUuid,
  clientApi,
  executeClientRequest,
} = require('./core');

function normalizeBackup(entry) {
  const attrs = entry?.attributes || entry || {};
  return {
    uuid: attrs.uuid || '',
    isSuccessful: Boolean(attrs.is_successful),
    isLocked: Boolean(attrs.is_locked),
    name: attrs.name || '',
    ignoredFiles: Array.isArray(attrs.ignored_files) ? attrs.ignored_files : [],
    checksum: attrs.checksum || null,
    bytes: Number(attrs.bytes || 0),
    createdAt: attrs.created_at || null,
    completedAt: attrs.completed_at || null,
  };
}

async function listBackups(identifier) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(() => clientApi.get(`/servers/${safeId}/backups`));
  return (data?.data || []).map(normalizeBackup);
}

async function createBackup(identifier, { name, ignored, isLocked } = {}) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const payload = {};
  if (name) payload.name = String(name).trim();
  if (ignored) payload.ignored = String(ignored);
  if (typeof isLocked === 'boolean') payload.is_locked = isLocked;
  const { data } = await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/backups`, payload),
    { retries: 0 }
  );
  return normalizeBackup(data);
}

async function getBackupDetails(identifier, backupUuid) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeBackup = assertSafeUuid(backupUuid, 'ERR_INVALID_BACKUP_ID');
  const { data } = await executeClientRequest(() => clientApi.get(`/servers/${safeId}/backups/${safeBackup}`));
  return normalizeBackup(data);
}

async function getBackupDownloadUrl(identifier, backupUuid) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeBackup = assertSafeUuid(backupUuid, 'ERR_INVALID_BACKUP_ID');
  const { data } = await executeClientRequest(
    () => clientApi.get(`/servers/${safeId}/backups/${safeBackup}/download`),
    { retries: 0 }
  );
  return { url: data?.attributes?.url || '' };
}

async function restoreBackup(identifier, backupUuid, { truncate = false } = {}) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeBackup = assertSafeUuid(backupUuid, 'ERR_INVALID_BACKUP_ID');
  await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/backups/${safeBackup}/restore`, { truncate: Boolean(truncate) }),
    { retries: 0 }
  );
  return true;
}

async function toggleBackupLock(identifier, backupUuid) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeBackup = assertSafeUuid(backupUuid, 'ERR_INVALID_BACKUP_ID');
  const { data } = await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/backups/${safeBackup}/lock`),
    { retries: 0 }
  );
  return normalizeBackup(data);
}

async function deleteBackup(identifier, backupUuid) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeBackup = assertSafeUuid(backupUuid, 'ERR_INVALID_BACKUP_ID');
  await executeClientRequest(
    () => clientApi.delete(`/servers/${safeId}/backups/${safeBackup}`),
    { retries: 0 }
  );
  return true;
}

module.exports = {
  listBackups,
  createBackup,
  getBackupDetails,
  getBackupDownloadUrl,
  restoreBackup,
  toggleBackupLock,
  deleteBackup,
};
