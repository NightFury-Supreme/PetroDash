const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const AppError = require('../utils/AppError');

const cdnDir = path.join(__dirname, '../../cdn');
let cdnDirPromise = null;

async function ensureCdnDir() {
  if (!cdnDirPromise) {
    cdnDirPromise = fs.promises.mkdir(cdnDir, { recursive: true }).catch((err) => {
      cdnDirPromise = null;
      throw err;
    });
  }
  await cdnDirPromise;
}

function matchesBytes(buf, bytes, offset) {
  return bytes.every((b, i) => buf[offset + i] === b);
}

function isInsideCdn(targetPath, baseDir) {
  return targetPath.startsWith(baseDir + path.sep);
}

async function validateMagicBytes(filePath) {
  let handle = null;
  try {
    const filename = path.basename(filePath);
    const resolvedCdnDir = path.resolve(__dirname, '../../cdn');
    const safePath = path.resolve(resolvedCdnDir, filename);
    if (!isInsideCdn(safePath, resolvedCdnDir)) return false;

    handle = await fs.promises.open(safePath, 'r');
    const buf = Buffer.alloc(12);
    const { bytesRead } = await handle.read(buf, 0, 12, 0);
    if (bytesRead < 12) return false;

    if (matchesBytes(buf, [0xff, 0xd8, 0xff], 0)) return true;
    if (matchesBytes(buf, [0x89, 0x50, 0x4e, 0x47], 0)) return true;
    if (matchesBytes(buf, [0x47, 0x49, 0x46, 0x38], 0)) return true;
    if (matchesBytes(buf, [0x52, 0x49, 0x46, 0x46], 0) && matchesBytes(buf, [0x57, 0x45, 0x42, 0x50], 8)) return true;
    return false;
  } catch (magicReadErr) {
    process.stderr.write(`[Upload] validateMagicBytes failed: ${magicReadErr.message}\n`);
    return false;
  } finally {
    if (handle !== null) {
      await handle.close().catch((closeErr) => {
        process.stderr.write(`[Upload] fd close failed: ${closeErr.message}\n`);
      });
    }
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureCdnDir()
      .then(() => cb(null, cdnDir))
      .catch((err) => cb(err));
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `asset_${crypto.randomBytes(12).toString('hex')}${ext}`);
  },
});

const fileFilter = (_req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];

  if (allowedTypes.includes(file.mimetype) && allowedExtensions.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only JPEG, PNG, GIF, and WEBP images are allowed.'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

const handleUploadError = (err, _req, _res, next) => {
  if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
    return next(new AppError('File size too large. Maximum size is 5MB.', 400, 'ERR_FILE_TOO_LARGE'));
  }
  if (err) {
    return next(new AppError('File upload failed', 400, 'ERR_UPLOAD_FAILED'));
  }
  return next();
};

async function deleteFile(filePath) {
  if (!filePath) return false;
  try {
    const filename = path.basename(filePath);
    const safeFilenameRegex = /^(asset_)?[a-f0-9_\-.]+\.(jpg|jpeg|png|gif|webp)$/i;
    if (!safeFilenameRegex.test(filename)) return false;

    const resolvedCdnDir = path.resolve(__dirname, '../../cdn');
    const safePath = path.resolve(resolvedCdnDir, filename);
    if (!isInsideCdn(safePath, resolvedCdnDir)) return false;

    await fs.promises.unlink(safePath);
    return true;
  } catch (error) {
    if (error?.code === 'ENOENT') return false;
    process.stderr.write(`[Upload] deleteFile failed: ${error.message}\n`);
    return false;
  }
}

module.exports = {
  upload,
  handleUploadError,
  deleteFile,
  validateMagicBytes,
  isInsideCdn,
};
