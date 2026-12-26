const os = require('os');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const AppError = require('../../../utils/AppError');
const { extractUserId } = require('../../../utils/controllerHelpers');
const { resolveManagedServer } = require('../server.runtime.helpers');
const { getServerMaxUploadBytes } = require('./manage.uploadLimit');
const { createRateLimiter } = require('../../../middleware/rateLimit');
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
  const readLimit = createRateLimiter(120, 60 * 1000);
  const writeLimit = createRateLimiter(45, 60 * 1000);
  const heavyLimit = createRateLimiter(15, 60 * 1000);

  const info = createInfoHandlers(isAdmin);
  const files = createFilesHandlers(isAdmin);
  const resources = createResourceHandlers(isAdmin);
  const automation = createAutomationHandlers(isAdmin);

  router.get('/details', readLimit, info.getDetails);
  router.post('/settings/rename', writeLimit, info.rename);
  router.post('/settings/reinstall', heavyLimit, info.reinstall);
  router.put('/settings/docker-image', writeLimit, info.updateDockerImage);
  router.get('/activity', readLimit, info.getActivity);

  router.get('/files/list', readLimit, files.list);
  router.get('/files/contents', readLimit, files.contents);
  router.post('/files/write', writeLimit, files.write);
  router.post('/files/create-folder', writeLimit, files.createFolder);
  router.put('/files/rename', writeLimit, files.rename);
  router.post('/files/copy', writeLimit, files.copy);
  router.post('/files/delete', writeLimit, files.remove);
  router.post('/files/compress', heavyLimit, files.compress);
  router.post('/files/decompress', heavyLimit, files.decompress);
  router.post('/files/chmod', writeLimit, files.chmod);
  router.get('/files/download', readLimit, files.download);
  router.get('/files/upload', writeLimit, files.upload);
  router.post('/files/upload', heavyLimit, createServerUploadMiddleware(isAdmin), files.uploadFile);
  router.post('/files/pull', heavyLimit, files.pull);

  router.get('/backups', readLimit, resources.listBackups);
  router.post('/backups', heavyLimit, resources.createBackup);
  router.get('/backups/:backupId', readLimit, resources.getBackup);
  router.get('/backups/:backupId/download', readLimit, resources.downloadBackup);
  router.post('/backups/:backupId/restore', heavyLimit, resources.restoreBackup);
  router.post('/backups/:backupId/lock', writeLimit, resources.toggleBackupLock);
  router.delete('/backups/:backupId', writeLimit, resources.deleteBackup);

  router.get('/databases', readLimit, resources.listDatabases);
  router.post('/databases', writeLimit, resources.createDatabase);
  router.post('/databases/:databaseId/rotate-password', writeLimit, resources.rotateDatabasePassword);
  router.delete('/databases/:databaseId', writeLimit, resources.deleteDatabase);

  router.get('/network/allocations', readLimit, resources.listAllocations);
  router.post('/network/allocations', writeLimit, resources.assignAllocation);
  router.post('/network/allocations/:allocationId', writeLimit, resources.setAllocationNotes);
  router.post('/network/allocations/:allocationId/primary', writeLimit, resources.setPrimaryAllocation);
  router.delete('/network/allocations/:allocationId', writeLimit, resources.deleteAllocation);

  router.get('/startup', readLimit, resources.getStartup);
  router.put('/startup/variable', writeLimit, resources.updateStartupVariable);

  router.get('/schedules', readLimit, automation.listSchedules);
  router.post('/schedules', writeLimit, automation.createSchedule);
  router.get('/schedules/:scheduleId', readLimit, automation.getSchedule);
  router.post('/schedules/:scheduleId', writeLimit, automation.updateSchedule);
  router.post('/schedules/:scheduleId/execute', heavyLimit, automation.executeSchedule);
  router.delete('/schedules/:scheduleId', writeLimit, automation.deleteSchedule);
  router.post('/schedules/:scheduleId/tasks', writeLimit, automation.createTask);
  router.post('/schedules/:scheduleId/tasks/:taskId', writeLimit, automation.updateTask);
  router.delete('/schedules/:scheduleId/tasks/:taskId', writeLimit, automation.deleteTask);

  router.get('/users', readLimit, automation.listSubusers);
  router.get('/users/search', readLimit, automation.searchSubusers);
  router.post('/users', writeLimit, automation.createSubuser);
  router.get('/users/:subuserId', readLimit, automation.getSubuser);
  router.post('/users/:subuserId', writeLimit, automation.updateSubuser);
  router.delete('/users/:subuserId', writeLimit, automation.deleteSubuser);

  return router;
}

module.exports = { createServerManageRouter };
