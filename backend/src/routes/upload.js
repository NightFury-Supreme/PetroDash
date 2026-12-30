const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const sharp = require('sharp');
const { upload, handleUploadError, deleteFile, validateMagicBytes, isInsideCdn } = require('../middleware/upload');
const { requireAdmin } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimit');
const { writeAudit } = require('../middleware/audit');
const { clearInvoiceLogoCache } = require('../lib/invoicePdfHelpers');
const AppError = require('../utils/AppError');

const router = express.Router();
const uploadLimiter = createRateLimiter(20, 15 * 60 * 1000, { prefix: 'rl:upload:icon:' });

async function unlinkSafe(targetPath) {
  if (!targetPath) return;
  try {
    await fs.promises.unlink(targetPath);
  } catch (err) {
    if (err && err.code !== 'ENOENT') {
      process.stderr.write(`[Upload] unlink failed: ${err.message}\n`);
    }
  }
}

router.post('/icon', requireAdmin, uploadLimiter, (req, res, next) => {
  upload.single('icon')(req, res, async (err) => {
    if (err) {
      return handleUploadError(err, req, res, next);
    }

    let safePath = null;
    try {
      if (!req.file) {
        throw AppError.badRequest('No file uploaded', 'ERR_UPLOAD_NO_FILE');
      }

      const cdnDir = path.resolve(__dirname, '../../cdn');
      safePath = path.resolve(cdnDir, path.basename(req.file.filename));

      if (!isInsideCdn(safePath, cdnDir)) {
        safePath = null;
        throw AppError.forbidden('Invalid file path', 'ERR_UPLOAD_INVALID_PATH');
      }

      if (!(await validateMagicBytes(safePath))) {
        throw AppError.badRequest('File content does not match a valid image', 'ERR_UPLOAD_INVALID_IMAGE');
      }

      const inputBuffer = await fs.promises.readFile(safePath);
      const optimizedFilename = `asset_${crypto.randomBytes(12).toString('hex')}.webp`;
      const optimizedPath = path.resolve(cdnDir, optimizedFilename);

      await sharp(inputBuffer, { limitInputPixels: 40000000, failOnError: true })
        .rotate()
        .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 88, effort: 4 })
        .toFile(optimizedPath);

      const stat = await fs.promises.stat(optimizedPath);
      const filePath = `/cdn/${optimizedFilename}`;
      clearInvoiceLogoCache();

      await writeAudit(req, 'admin.upload.icon', 'upload', optimizedFilename, {
        filename: optimizedFilename,
        size: stat.size,
        mimetype: 'image/webp',
      });

      return res.status(200).json({
        filePath,
        filename: optimizedFilename,
        size: stat.size,
        mimetype: 'image/webp',
      });
    } catch (error) {
      return next(error instanceof AppError ? error : AppError.internal('Failed to upload file', 'ERR_UPLOAD_FAILED'));
    } finally {
      await unlinkSafe(safePath);
    }
  });
});

router.delete('/icon', requireAdmin, async (req, res, next) => {
  try {
    const { filePath } = req.body || {};

    if (!filePath) {
      throw AppError.badRequest('File path is required', 'ERR_UPLOAD_PATH_REQUIRED');
    }

    if (typeof filePath !== 'string' || filePath.length > 255) {
      throw AppError.badRequest('Invalid file path format', 'ERR_UPLOAD_INVALID_FORMAT');
    }

    const deleted = await deleteFile(filePath);
    if (!deleted) {
      throw AppError.notFound('File not found or cannot be deleted', 'ERR_UPLOAD_FILE_NOT_FOUND');
    }
    clearInvoiceLogoCache();

    await writeAudit(req, 'admin.upload.delete', 'upload', path.basename(filePath), { filePath });

    return res.status(200).json({ ok: true });
  } catch (error) {
    return next(error instanceof AppError ? error : AppError.internal('Failed to delete file', 'ERR_UPLOAD_DELETE_FAILED'));
  }
});

module.exports = router;
