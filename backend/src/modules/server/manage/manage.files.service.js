const fs = require('fs');
const os = require('os');
const path = require('path');
const clientApi = require('../../../services/pterodactylClient');
const { assertSafePath, assertSafeRelativeName } = require('../../../services/pteroClient/core');
const { getPanelBaseUrl } = require('../../../services/pterodactylHttp');
const AppError = require('../../../utils/AppError');
const { mapClientApiError, resolveManagedServer } = require('../server.runtime.helpers');

const UPLOAD_FETCH_TIMEOUT_MS = 120000;
const TEMP_UPLOAD_ROOT = path.resolve(os.tmpdir());

function resolveTempUploadPath(rawPath) {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    throw AppError.badRequest('File is required', 'ERR_FILE_REQUIRED');
  }
  const resolved = path.resolve(rawPath);
  const rootPrefix = TEMP_UPLOAD_ROOT.endsWith(path.sep) ? TEMP_UPLOAD_ROOT : `${TEMP_UPLOAD_ROOT}${path.sep}`;
  if (!resolved.startsWith(rootPrefix) || !path.basename(resolved).startsWith('petrodash-upload-')) {
    throw AppError.badRequest('Invalid upload temp path', 'ERR_INVALID_FILE_PATH');
  }
  return resolved;
}

async function callFiles(ctx, allowSuspended, fn) {
  const { server, identifier } = await resolveManagedServer({ ...ctx, allowSuspended });
  try {
    const result = await fn(identifier);
    return { server, result };
  } catch (err) {
    throw mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
  }
}

const listFiles = (ctx, directory) =>
  callFiles(ctx, ctx.isAdmin, (id) => clientApi.listFiles(id, directory));

const getFileContents = (ctx, file) =>
  callFiles(ctx, ctx.isAdmin, (id) => clientApi.getFileContents(id, file));

const writeFileContents = (ctx, file, content) =>
  callFiles(ctx, false, (id) => clientApi.writeFileContents(id, file, content));

const createFolder = (ctx, root, name) =>
  callFiles(ctx, false, (id) => clientApi.createFolder(id, root, name));

const renameFiles = (ctx, root, files) =>
  callFiles(ctx, false, (id) => clientApi.renameFiles(id, root, files));

const copyFile = (ctx, location) =>
  callFiles(ctx, false, (id) => clientApi.copyFile(id, location));

const deleteFiles = (ctx, root, files) =>
  callFiles(ctx, false, (id) => clientApi.deleteFiles(id, root, files));

const compressFiles = (ctx, root, files) =>
  callFiles(ctx, false, (id) => clientApi.compressFiles(id, root, files));

const decompressFile = (ctx, root, file) =>
  callFiles(ctx, false, (id) => clientApi.decompressFile(id, root, file));

const chmodFiles = (ctx, root, files) =>
  callFiles(ctx, false, (id) => clientApi.chmodFiles(id, root, files));

const getDownloadUrl = (ctx, file) =>
  callFiles(ctx, ctx.isAdmin, (id) => clientApi.getDownloadUrl(id, file));

const getUploadUrl = (ctx) =>
  callFiles(ctx, false, (id) => clientApi.getUploadUrl(id));

const pullFile = (ctx, payload) =>
  callFiles(ctx, false, (id) => clientApi.pullFile(id, payload));

async function uploadFile(ctx, directory, file, managedServer = null, maxUploadBytes = null) {
  if (!file || !file.path) {
    throw AppError.badRequest('File is required', 'ERR_FILE_REQUIRED');
  }
  const safeDir = assertSafePath(directory, { defaultRoot: true });
  const baseName = path.basename(String(file.originalname || 'upload').replace(/\\/g, '/'));
  const safeName = assertSafeRelativeName(baseName);
  const { server, identifier } = managedServer || await resolveManagedServer({ ...ctx, allowSuspended: false });

  try {
    const { url } = await clientApi.getUploadUrl(identifier);
    if (!url) {
      throw AppError.serviceUnavailable('Upload URL unavailable', 'ERR_CLIENT_API_FAILED');
    }
    const target = new URL(url);
    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      throw AppError.serviceUnavailable('Invalid upload URL protocol', 'ERR_CLIENT_API_FAILED');
    }
    target.searchParams.set('directory', safeDir);

    const safeTempPath = resolveTempUploadPath(file.path);
    const blob = await fs.openAsBlob(safeTempPath, { type: file.mimetype || 'application/octet-stream' });
    const formData = new FormData();
    formData.append('files', blob, safeName);

    const panelBase = getPanelBaseUrl();
    const headers = panelBase ? { Origin: new URL(panelBase).origin } : {};
    const response = await fetch(target.toString(), {
      method: 'POST',
      headers,
      body: formData,
      signal: AbortSignal.timeout(UPLOAD_FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      const status = response.status;
      if (status === 413) {
        throw AppError.badRequest(
          'File exceeds the web upload limit. Please use SFTP instead.',
          'ERR_FILE_TOO_LARGE_USE_SFTP',
          maxUploadBytes !== null ? { maxUploadBytes } : undefined
        );
      }
      if (status === 401 || status === 403) {
        throw AppError.serviceUnavailable('Panel upload authorization failed', 'ERR_CLIENT_API_UNAUTHORIZED');
      }
      if (status === 429) {
        throw AppError.tooManyRequests('Panel rate limit exceeded', 'ERR_PANEL_RATE_LIMITED');
      }
      throw AppError.serviceUnavailable('Panel file upload failed', 'ERR_CLIENT_API_FAILED');
    }

    return { server, result: { ok: true, directory: safeDir, filename: safeName, bytes: Number(file.size || 0) } };
  } catch (err) {
    throw mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
  }
}

module.exports = {
  listFiles,
  getFileContents,
  writeFileContents,
  createFolder,
  renameFiles,
  copyFile,
  deleteFiles,
  compressFiles,
  decompressFile,
  chmodFiles,
  getDownloadUrl,
  getUploadUrl,
  uploadFile,
  pullFile,
  resolveTempUploadPath,
};
