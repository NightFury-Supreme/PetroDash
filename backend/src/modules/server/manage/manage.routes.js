const os = require('os');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const AppError = require('../../../utils/AppError');
const { extractUserId } = require('../../../utils/controllerHelpers');
const { resolveManagedServer } = require('../server.runtime.helpers');
const { getServerMaxUploadBytes } = require('./manage.uploadLimit');
const { createRateLimiter } = require('../../../middleware/rateLimit');
const { requireAdmin } = require('../../../middleware/auth');
const { createInfoHandlers } = require('./manage.info.controller');
const { createFilesHandlers } = require('./manage.files.controller');
const { createResourceHandlers } = require('./manage.resources.controller');
const { createAutomationHandlers } = require('./manage.automation.controller');

const MULTIPART_OVERHEAD_BYTES = 1024 * 1024;
const FALLBACK_MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const uploadStorage = multer.diskStorage({
  destination: os.tmpdir(),
  filename: (_req, _file, cb) => {
    cb(null, `petrodash-upload-${Date.now()}-${crypto.randomBytes(12).toString('hex')}`);
  },
});

function createUploadTooLargeError(maxUploadBytes) {
  return AppError.badRequest(
    'File exceeds the web upload limit. Please use SFTP instead.',
    'ERR_FILE_TOO_LARGE_USE_SFTP',
    maxUploadBytes !== null ? { maxUploadBytes } : undefined
  );
}

function createServerUploadMiddleware(isAdmin) {
  return async (req, res, next) => {
    try {
      const resolved = await resolveManagedServer({
        userId: extractUserId(req),
        serverId: req.params.id,
        isAdmin: Boolean(isAdmin),
        actorRole: req?.user?.role || (isAdmin ? 'admin' : 'user'),
        allowSuspended: false,
        requiredPermission: 'file.create',
      });
      const maxUploadBytes = await getServerMaxUploadBytes(resolved.server);
      const effectiveMaxUploadBytes = maxUploadBytes !== null ? maxUploadBytes : FALLBACK_MAX_UPLOAD_BYTES;
      req.managedServer = resolved;
      req.maxUploadBytes = effectiveMaxUploadBytes;

      const contentLength = Number(req.headers['content-length']);
      if (Number.isFinite(contentLength) && contentLength > effectiveMaxUploadBytes + MULTIPART_OVERHEAD_BYTES) {
        return next(createUploadTooLargeError(effectiveMaxUploadBytes));
      }

      const limits = { files: 1, fileSize: effectiveMaxUploadBytes };
      const uploadSingle = multer({ storage: uploadStorage, limits }).single('file');
      uploadSingle(req, res, (err) => {
        if (err && err.code === 'LIMIT_FILE_SIZE') {
          return next(createUploadTooLargeError(effectiveMaxUploadBytes));
        }
        return next(err);
      });
    } catch (err) {
      return next(err);
    }
  };
}

function createServerManageRouter({ isAdmin = false } = {}) {
  const router = express.Router({ mergeParams: true });
  const scope = isAdmin ? 'admin' : 'user';
  const readLimit = createRateLimiter(120, 60 * 1000, { prefix: `rl:srv_mgr:${scope}:read:` });
  const writeLimit = createRateLimiter(45, 60 * 1000, { prefix: `rl:srv_mgr:${scope}:write:` });
  const heavyLimit = createRateLimiter(15, 60 * 1000, { prefix: `rl:srv_mgr:${scope}:heavy:` });
  const adminWrite = isAdmin ? [requireAdmin] : [];

  const info = createInfoHandlers(isAdmin);
  const files = createFilesHandlers(isAdmin);
  const resources = createResourceHandlers(isAdmin);
  const automation = createAutomationHandlers(isAdmin);

  router.get('/details', readLimit, info.getDetails);
  router.post('/settings/rename', ...adminWrite, writeLimit, info.rename);
  router.post('/settings/reinstall', ...adminWrite, heavyLimit, info.reinstall);
  router.put('/settings/docker-image', ...adminWrite, writeLimit, info.updateDockerImage);
  router.get('/activity', readLimit, info.getActivity);

  router.get('/files/list', readLimit, files.list);
  router.get('/files/contents', readLimit, files.contents);
  router.post('/files/write', ...adminWrite, writeLimit, files.write);
  router.post('/files/create-folder', ...adminWrite, writeLimit, files.createFolder);
  router.put('/files/rename', ...adminWrite, writeLimit, files.rename);
  router.post('/files/copy', ...adminWrite, writeLimit, files.copy);
  router.post('/files/delete', ...adminWrite, writeLimit, files.remove);
  router.post('/files/compress', ...adminWrite, heavyLimit, files.compress);
  router.post('/files/decompress', ...adminWrite, heavyLimit, files.decompress);
  router.post('/files/chmod', ...adminWrite, writeLimit, files.chmod);
  router.get('/files/download', ...adminWrite, readLimit, files.download);
  router.get('/files/upload', ...adminWrite, writeLimit, files.upload);
  router.post('/files/upload', ...adminWrite, heavyLimit, createServerUploadMiddleware(isAdmin), files.uploadFile);
  router.post('/files/pull', ...adminWrite, heavyLimit, files.pull);

  router.get('/backups', readLimit, resources.listBackups);
  router.post('/backups', ...adminWrite, heavyLimit, resources.createBackup);
  router.get('/backups/:backupId', readLimit, resources.getBackup);
  router.get('/backups/:backupId/download', ...adminWrite, readLimit, resources.downloadBackup);
  router.post('/backups/:backupId/restore', ...adminWrite, heavyLimit, resources.restoreBackup);
  router.post('/backups/:backupId/lock', ...adminWrite, writeLimit, resources.toggleBackupLock);
  router.delete('/backups/:backupId', ...adminWrite, writeLimit, resources.deleteBackup);

  router.get('/databases', readLimit, resources.listDatabases);
  router.post('/databases', ...adminWrite, writeLimit, resources.createDatabase);
  router.post('/databases/:databaseId/rotate-password', ...adminWrite, writeLimit, resources.rotateDatabasePassword);
  router.delete('/databases/:databaseId', ...adminWrite, writeLimit, resources.deleteDatabase);

  router.get('/network/allocations', readLimit, resources.listAllocations);
  router.post('/network/allocations', ...adminWrite, writeLimit, resources.assignAllocation);
  router.post('/network/allocations/:allocationId', ...adminWrite, writeLimit, resources.setAllocationNotes);
  router.post('/network/allocations/:allocationId/primary', ...adminWrite, writeLimit, resources.setPrimaryAllocation);
  router.delete('/network/allocations/:allocationId', ...adminWrite, writeLimit, resources.deleteAllocation);

  router.get('/startup', ...adminWrite, readLimit, resources.getStartup);
  router.put('/startup/variable', ...adminWrite, writeLimit, resources.updateStartupVariable);

  router.get('/schedules', readLimit, automation.listSchedules);
  router.post('/schedules', ...adminWrite, writeLimit, automation.createSchedule);
  router.get('/schedules/:scheduleId', readLimit, automation.getSchedule);
  router.post('/schedules/:scheduleId', ...adminWrite, writeLimit, automation.updateSchedule);
  router.post('/schedules/:scheduleId/execute', ...adminWrite, heavyLimit, automation.executeSchedule);
  router.delete('/schedules/:scheduleId', ...adminWrite, writeLimit, automation.deleteSchedule);
  router.post('/schedules/:scheduleId/tasks', ...adminWrite, writeLimit, automation.createTask);
  router.post('/schedules/:scheduleId/tasks/:taskId', ...adminWrite, writeLimit, automation.updateTask);
  router.delete('/schedules/:scheduleId/tasks/:taskId', ...adminWrite, writeLimit, automation.deleteTask);

  router.get('/users', readLimit, automation.listSubusers);
  router.get('/users/search', readLimit, automation.searchSubusers);
  router.post('/users', ...adminWrite, writeLimit, automation.createSubuser);
  router.get('/users/:subuserId', readLimit, automation.getSubuser);
  router.post('/users/:subuserId', ...adminWrite, writeLimit, automation.updateSubuser);
  router.delete('/users/:subuserId', ...adminWrite, writeLimit, automation.deleteSubuser);

  return router;
}

module.exports = { createServerManageRouter };
