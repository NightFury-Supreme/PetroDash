const fs = require('fs');
const filesService = require('./manage.files.service');
const {
  filesListQuerySchema,
  filePathQuerySchema,
  writeFileSchema,
  createFolderSchema,
  renameFilesSchema,
  copyFileSchema,
  filesListBodySchema,
  decompressFileSchema,
  chmodFilesSchema,
  pullFileSchema,
} = require('./manage.schemas');
const { parseOrThrow, makeAction, auditServerAction, sendNoCache } = require('./manage.http');
const {
  joinAuditPath,
  formatAuditFileList,
  describeRenameOrMove,
  sanitizePullUrl,
} = require('./manage.auditHelpers');

function createFilesHandlers(isAdmin) {
  return {
    list: makeAction(isAdmin, async (req, res, ctx) => {
      const { directory } = parseOrThrow(filesListQuerySchema, req.query, 'ERR_INVALID_QUERY_PARAMS');
      const { result } = await filesService.listFiles(ctx, directory);
      return sendNoCache(res, { data: result });
    }, 'file.read'),
    contents: makeAction(isAdmin, async (req, res, ctx) => {
      const { file } = parseOrThrow(filePathQuerySchema, req.query, 'ERR_INVALID_FILE_PATH');
      const { result } = await filesService.getFileContents(ctx, file);
      return sendNoCache(res, { file, content: result });
    }, 'file.read-content'),
    write: makeAction(isAdmin, async (req, res, ctx) => {
      const { file, content } = parseOrThrow(writeFileSchema, req.body);
      const { server } = await filesService.writeFileContents(ctx, file, content);
      await auditServerAction(req, isAdmin, 'file.write', server, { file, bytes: Buffer.byteLength(content, 'utf8') });
      return sendNoCache(res, { ok: true, file });
    }, 'file.update'),
    createFolder: makeAction(isAdmin, async (req, res, ctx) => {
      const { root, name } = parseOrThrow(createFolderSchema, req.body);
      const { server } = await filesService.createFolder(ctx, root, name);
      await auditServerAction(req, isAdmin, 'file.mkdir', server, {
        root,
        name,
        path: joinAuditPath(root, name),
      });
      return sendNoCache(res, { ok: true });
    }, 'file.create'),
    rename: makeAction(isAdmin, async (req, res, ctx) => {
      const { root, files } = parseOrThrow(renameFilesSchema, req.body);
      const { server } = await filesService.renameFiles(ctx, root, files);
      const { action, details } = describeRenameOrMove(root, files);
      await auditServerAction(req, isAdmin, action, server, details);
      return sendNoCache(res, { ok: true });
    }, 'file.update'),
    copy: makeAction(isAdmin, async (req, res, ctx) => {
      const { location } = parseOrThrow(copyFileSchema, req.body);
      const { server } = await filesService.copyFile(ctx, location);
      await auditServerAction(req, isAdmin, 'file.copy', server, { location });
      return sendNoCache(res, { ok: true });
    }, 'file.create'),
    remove: makeAction(isAdmin, async (req, res, ctx) => {
      const { root, files } = parseOrThrow(filesListBodySchema, req.body);
      const { server } = await filesService.deleteFiles(ctx, root, files);
      await auditServerAction(req, isAdmin, 'file.delete', server, {
        root,
        count: files.length,
        files: formatAuditFileList(root, files),
      });
      return sendNoCache(res, { ok: true });
    }, 'file.delete'),
    compress: makeAction(isAdmin, async (req, res, ctx) => {
      const { root, files } = parseOrThrow(filesListBodySchema, req.body);
      const { server, result } = await filesService.compressFiles(ctx, root, files);
      await auditServerAction(req, isAdmin, 'file.compress', server, {
        root,
        count: files.length,
        files: formatAuditFileList(root, files),
        ...(result?.name ? { archive: joinAuditPath(root, result.name) } : {}),
      });
      return sendNoCache(res, { archive: result });
    }, 'file.archive'),
    decompress: makeAction(isAdmin, async (req, res, ctx) => {
      const { root, file } = parseOrThrow(decompressFileSchema, req.body);
      const { server } = await filesService.decompressFile(ctx, root, file);
      await auditServerAction(req, isAdmin, 'file.decompress', server, {
        root,
        file: joinAuditPath(root, file),
      });
      return sendNoCache(res, { ok: true });
    }, 'file.archive'),
    chmod: makeAction(isAdmin, async (req, res, ctx) => {
      const { root, files } = parseOrThrow(chmodFilesSchema, req.body);
      const { server } = await filesService.chmodFiles(ctx, root, files);
      await auditServerAction(req, isAdmin, 'file.chmod', server, {
        root,
        count: files.length,
        files: files.map((entry) => `${joinAuditPath(root, entry.file)} (${entry.mode})`),
      });
      return sendNoCache(res, { ok: true });
    }, 'file.update'),
    download: makeAction(isAdmin, async (req, res, ctx) => {
      const { file } = parseOrThrow(filePathQuerySchema, req.query, 'ERR_INVALID_FILE_PATH');
      const { result } = await filesService.getDownloadUrl(ctx, file);
      return sendNoCache(res, result);
    }, 'file.read-content'),
    upload: makeAction(isAdmin, async (_req, res, ctx) => {
      const { result } = await filesService.getUploadUrl(ctx);
      return sendNoCache(res, result);
    }, 'file.create'),
    uploadFile: makeAction(isAdmin, async (req, res, ctx) => {
      const file = req.file;
      try {
        const directory = req.body?.directory || req.query?.directory || '/';
        const { server, result } = await filesService.uploadFile(
          ctx,
          directory,
          file,
          req.managedServer || null,
          req.maxUploadBytes ?? null
        );
        await auditServerAction(
          req,
          isAdmin,
          'file.upload',
          server,
          {
            directory: result.directory,
            filename: result.filename,
            file: joinAuditPath(result.directory, result.filename),
            bytes: result.bytes,
          },
          201
        );
        return sendNoCache(res, result, 201);
      } finally {
        if (file?.path) {
          try {
            const safeTempPath = filesService.resolveTempUploadPath(file.path);
            await fs.promises.unlink(safeTempPath);
          } catch (unlinkErr) {
            if (unlinkErr?.code !== 'ENOENT') {
              process.stderr.write(`[ServerUpload] Failed to remove temp file: ${unlinkErr?.message || unlinkErr}\n`);
            }
          }
        }
      }
    }, 'file.create'),
    pull: makeAction(isAdmin, async (req, res, ctx) => {
      const payload = parseOrThrow(pullFileSchema, req.body);
      const { server } = await filesService.pullFile(ctx, payload);
      await auditServerAction(req, isAdmin, 'file.pull', server, {
        directory: payload.directory,
        url: sanitizePullUrl(payload.url),
        ...(payload.filename ? { filename: payload.filename } : {}),
      });
      return sendNoCache(res, { ok: true });
    }, 'file.create'),
  };
}

module.exports = { createFilesHandlers };
