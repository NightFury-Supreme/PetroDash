const clientApi = require('../../../services/pterodactylClient');
const { mapClientApiError, resolveManagedServer } = require('../server.runtime.helpers');
const { sanitizeDatabaseForAccess } = require('../server.permissions');

async function callResource(ctx, allowSuspended, fn) {
  const { server, identifier, access } = await resolveManagedServer({ ...ctx, allowSuspended });
  try {
    const result = await fn(identifier, access);
    return { server, result, access };
  } catch (err) {
    throw mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
  }
}

const listBackups = (ctx) =>
  callResource(ctx, ctx.isAdmin, (id) => clientApi.listBackups(id));
const createBackup = (ctx, payload) =>
  callResource(ctx, false, (id) => clientApi.createBackup(id, payload));
const getBackupDetails = (ctx, backupUuid) =>
  callResource(ctx, ctx.isAdmin, (id) => clientApi.getBackupDetails(id, backupUuid));
const getBackupDownloadUrl = (ctx, backupUuid) =>
  callResource(ctx, ctx.isAdmin, (id) => clientApi.getBackupDownloadUrl(id, backupUuid));
const restoreBackup = (ctx, backupUuid, payload) =>
  callResource(ctx, false, (id) => clientApi.restoreBackup(id, backupUuid, payload));
const toggleBackupLock = (ctx, backupUuid) =>
  callResource(ctx, false, (id) => clientApi.toggleBackupLock(id, backupUuid));
const deleteBackup = (ctx, backupUuid) =>
  callResource(ctx, false, (id) => clientApi.deleteBackup(id, backupUuid));

const listDatabases = (ctx) =>
  callResource(ctx, ctx.isAdmin, async (id, access) => {
    const list = await clientApi.listDatabases(id);
    return list.map((db) => sanitizeDatabaseForAccess(db, access));
  });
const createDatabase = (ctx, payload) =>
  callResource(ctx, false, async (id, access) => {
    const db = await clientApi.createDatabase(id, payload);
    return sanitizeDatabaseForAccess(db, access);
  });
const rotateDatabasePassword = (ctx, databaseId) =>
  callResource(ctx, false, async (id, access) => {
    const db = await clientApi.rotateDatabasePassword(id, databaseId);
    return sanitizeDatabaseForAccess(db, access);
  });
const deleteDatabase = (ctx, databaseId) =>
  callResource(ctx, false, (id) => clientApi.deleteDatabase(id, databaseId));

const listAllocations = (ctx) =>
  callResource(ctx, ctx.isAdmin, (id) => clientApi.listAllocations(id));
const DEFAULT_ALLOCATION_NOTE = 'Additional port';

const assignAllocation = (ctx) =>
  callResource(ctx, false, async (id) => {
    const allocation = await clientApi.assignAllocation(id);
    if (!allocation.notes && allocation.id > 0) {
      return clientApi.setAllocationNotes(id, allocation.id, DEFAULT_ALLOCATION_NOTE);
    }
    return allocation;
  });
const setAllocationNotes = (ctx, allocationId, notes) =>
  callResource(ctx, false, (id) => clientApi.setAllocationNotes(id, allocationId, notes));
const setPrimaryAllocation = (ctx, allocationId) =>
  callResource(ctx, false, (id) => clientApi.setPrimaryAllocation(id, allocationId));
const deleteAllocation = (ctx, allocationId) =>
  callResource(ctx, false, (id) => clientApi.deleteAllocation(id, allocationId));

const getStartup = (ctx) =>
  callResource(ctx, ctx.isAdmin, (id) => clientApi.getStartup(id));
const updateStartupVariable = (ctx, payload) =>
  callResource(ctx, false, (id) => clientApi.updateStartupVariable(id, payload));

module.exports = {
  listBackups,
  createBackup,
  getBackupDetails,
  getBackupDownloadUrl,
  restoreBackup,
  toggleBackupLock,
  deleteBackup,
  listDatabases,
  createDatabase,
  rotateDatabasePassword,
  deleteDatabase,
  listAllocations,
  assignAllocation,
  setAllocationNotes,
  setPrimaryAllocation,
  deleteAllocation,
  getStartup,
  updateStartupVariable,
};
