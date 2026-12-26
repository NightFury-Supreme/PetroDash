const resourceService = require('./manage.resources.service');
const {
  createBackupSchema,
  restoreBackupSchema,
  createDatabaseSchema,
  allocationNotesSchema,
  startupVariableSchema,
} = require('./manage.schemas');
const { parseOrThrow, makeAction, auditServerAction, sendNoCache } = require('./manage.http');
const { redactStartupVariable, formatAllocationAddress } = require('./manage.auditHelpers');

function createResourceHandlers(isAdmin) {
  return {
    listBackups: makeAction(isAdmin, async (_req, res, ctx) => {
      const { result } = await resourceService.listBackups(ctx);
      return sendNoCache(res, { data: result });
    }, 'backup.read'),
    createBackup: makeAction(isAdmin, async (req, res, ctx) => {
      const payload = parseOrThrow(createBackupSchema, req.body || {});
      const { server, result } = await resourceService.createBackup(ctx, payload);
      await auditServerAction(
        req,
        isAdmin,
        'backup.create',
        server,
        {
          backupId: result.uuid,
          name: result.name,
          locked: result.isLocked,
          ...(payload.ignored ? { ignored: payload.ignored } : {}),
        },
        201
      );
      return sendNoCache(res, result, 201);
    }, 'backup.create'),
    getBackup: makeAction(isAdmin, async (req, res, ctx) => {
      const { result } = await resourceService.getBackupDetails(ctx, req.params.backupId);
      return sendNoCache(res, result);
    }, 'backup.read'),
    downloadBackup: makeAction(isAdmin, async (req, res, ctx) => {
      const { result } = await resourceService.getBackupDownloadUrl(ctx, req.params.backupId);
      return sendNoCache(res, result);
    }, 'backup.download'),
    restoreBackup: makeAction(isAdmin, async (req, res, ctx) => {
      const payload = parseOrThrow(restoreBackupSchema, req.body || {});
      const { server } = await resourceService.restoreBackup(ctx, req.params.backupId, payload);
      await auditServerAction(req, isAdmin, 'backup.restore', server, {
        backupId: req.params.backupId,
        truncate: payload.truncate,
      });
      return sendNoCache(res, { ok: true });
    }, 'backup.restore'),
    toggleBackupLock: makeAction(isAdmin, async (req, res, ctx) => {
      const { server, result } = await resourceService.toggleBackupLock(ctx, req.params.backupId);
      await auditServerAction(req, isAdmin, 'backup.lock', server, {
        backupId: req.params.backupId,
        ...(result.name ? { name: result.name } : {}),
        locked: result.isLocked,
      });
      return sendNoCache(res, result);
    }, 'backup.create'),
    deleteBackup: makeAction(isAdmin, async (req, res, ctx) => {
      const { server } = await resourceService.deleteBackup(ctx, req.params.backupId);
      await auditServerAction(req, isAdmin, 'backup.delete', server, { backupId: req.params.backupId });
      return sendNoCache(res, { ok: true });
    }, 'backup.delete'),

    listDatabases: makeAction(isAdmin, async (_req, res, ctx) => {
      const { result } = await resourceService.listDatabases(ctx);
      return sendNoCache(res, { data: result });
    }, 'database.read'),
    createDatabase: makeAction(isAdmin, async (req, res, ctx) => {
      const payload = parseOrThrow(createDatabaseSchema, req.body);
      const { server, result } = await resourceService.createDatabase(ctx, payload);
      await auditServerAction(
        req,
        isAdmin,
        'database.create',
        server,
        { databaseId: result.id, name: result.name, remote: payload.remote },
        201
      );
      return sendNoCache(res, result, 201);
    }, 'database.create'),
    rotateDatabasePassword: makeAction(isAdmin, async (req, res, ctx) => {
      const { server, result } = await resourceService.rotateDatabasePassword(ctx, req.params.databaseId);
      await auditServerAction(req, isAdmin, 'database.rotate', server, {
        databaseId: req.params.databaseId,
        ...(result?.name ? { name: result.name } : {}),
      });
      return sendNoCache(res, result);
    }, 'database.update'),
    deleteDatabase: makeAction(isAdmin, async (req, res, ctx) => {
      const { server } = await resourceService.deleteDatabase(ctx, req.params.databaseId);
      await auditServerAction(req, isAdmin, 'database.delete', server, { databaseId: req.params.databaseId });
      return sendNoCache(res, { ok: true });
    }, 'database.delete'),

    listAllocations: makeAction(isAdmin, async (_req, res, ctx) => {
      const { result } = await resourceService.listAllocations(ctx);
      return sendNoCache(res, { data: result });
    }, 'allocation.read'),
    assignAllocation: makeAction(isAdmin, async (req, res, ctx) => {
      const { server, result } = await resourceService.assignAllocation(ctx);
      const address = formatAllocationAddress(result);
      await auditServerAction(
        req,
        isAdmin,
        'allocation.assign',
        server,
        {
          allocationId: result.id,
          port: result.port,
          ...(address ? { address } : {}),
          ...(result.notes ? { notes: result.notes } : {}),
        },
        201
      );
      return sendNoCache(res, result, 201);
    }, 'allocation.create'),
    setAllocationNotes: makeAction(isAdmin, async (req, res, ctx) => {
      const { notes } = parseOrThrow(allocationNotesSchema, req.body || {});
      const { server, result } = await resourceService.setAllocationNotes(ctx, req.params.allocationId, notes);
      const address = formatAllocationAddress(result);
      await auditServerAction(req, isAdmin, 'allocation.notes', server, {
        allocationId: result.id,
        port: result.port,
        ...(address ? { address } : {}),
        notes,
      });
      return sendNoCache(res, result);
    }, 'allocation.update'),
    setPrimaryAllocation: makeAction(isAdmin, async (req, res, ctx) => {
      const { server, result } = await resourceService.setPrimaryAllocation(ctx, req.params.allocationId);
      const address = formatAllocationAddress(result);
      await auditServerAction(req, isAdmin, 'allocation.primary', server, {
        allocationId: result.id,
        port: result.port,
        ...(address ? { address } : {}),
      });
      return sendNoCache(res, result);
    }, 'allocation.update'),
    deleteAllocation: makeAction(isAdmin, async (req, res, ctx) => {
      const { server } = await resourceService.deleteAllocation(ctx, req.params.allocationId);
      await auditServerAction(req, isAdmin, 'allocation.delete', server, { allocationId: Number(req.params.allocationId) });
      return sendNoCache(res, { ok: true });
    }, 'allocation.delete'),

    getStartup: makeAction(isAdmin, async (_req, res, ctx) => {
      const { result } = await resourceService.getStartup(ctx);
      return sendNoCache(res, result);
    }, 'startup.read'),
    updateStartupVariable: makeAction(isAdmin, async (req, res, ctx) => {
      const payload = parseOrThrow(startupVariableSchema, req.body);
      const { server, result } = await resourceService.updateStartupVariable(ctx, payload);
      await auditServerAction(req, isAdmin, 'startup.variable', server, {
        key: payload.key,
        value: redactStartupVariable(payload.key, payload.value),
      });
      return sendNoCache(res, result);
    }, 'startup.update'),
  };
}

module.exports = { createResourceHandlers };
