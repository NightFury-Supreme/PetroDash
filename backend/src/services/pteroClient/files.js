const AppError = require('../../utils/AppError');
const {
  MAX_FILE_CONTENT_BYTES,
  assertClientApiConfigured,
  assertValidIdentifier,
  assertSafePath,
  assertSafeRelativeName,
  assertSafeHttpUrlAsync,
  clientApi,
  executeClientRequest,
} = require('./core');

function normalizeFileObject(entry) {
  const attrs = entry?.attributes || entry || {};
  return {
    name: attrs.name || '',
    mode: attrs.mode || '',
    modeBits: attrs.mode_bits || '',
    size: Number(attrs.size || 0),
    isFile: Boolean(attrs.is_file),
    isSymlink: Boolean(attrs.is_symlink),
    mimetype: attrs.mimetype || '',
    createdAt: attrs.created_at || null,
    modifiedAt: attrs.modified_at || null,
  };
}

async function listFiles(identifier, directory = '/') {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeDir = assertSafePath(directory, { defaultRoot: true });
  const { data } = await executeClientRequest(() =>
    clientApi.get(`/servers/${safeId}/files/list`, { params: { directory: safeDir } })
  );
  return (data?.data || []).map(normalizeFileObject);
}

const BINARY_EXTENSIONS = new Set([
  'jar', 'war', 'ear', 'zip', 'gz', 'tgz', 'tar', 'bz2', 'xz', 'rar', '7z', 'zst',
  'exe', 'dll', 'so', 'dylib', 'bin', 'wsl', 'vhdx', 'iso', 'img', 'dmg', 'deb',
  'rpm', 'msi', 'apk', 'class', 'pyc', 'pyo', 'wasm', 'o', 'a', 'obj',
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'tiff', 'tif', 'avif', 'heic',
  'mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a', 'wma', 'mp4', 'mkv', 'avi', 'mov', 'webm', 'wmv', 'flv',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods',
  'ttf', 'otf', 'woff', 'woff2', 'eot',
  'db', 'sqlite', 'sqlite3', 'mdb', 'mca', 'mcr', 'nbt', 'dat', 'schematic', 'schem', 'litematic',
  'pack', 'p12', 'pfx', 'jks', 'keystore', 'der',
]);

function assertEditableFilePath(safePath) {
  const filename = safePath.split('/').pop() || '';
  const dotIndex = filename.lastIndexOf('.');
  if (dotIndex > 0 && dotIndex < filename.length - 1) {
    const ext = filename.slice(dotIndex + 1).toLowerCase();
    if (BINARY_EXTENSIONS.has(ext)) {
      throw AppError.badRequest('Only text files can be edited', 'ERR_FILE_NOT_TEXT');
    }
  }
}

function assertTextContent(text) {
  const sampleLength = Math.min(text.length, 8192);
  for (let i = 0; i < sampleLength; i += 1) {
    if (text.charCodeAt(i) === 0) {
      throw AppError.badRequest('Only text files can be edited', 'ERR_FILE_NOT_TEXT');
    }
  }
}

async function getFileContents(identifier, file) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeFile = assertSafePath(file);
  assertEditableFilePath(safeFile);
  const { data } = await executeClientRequest(() =>
    clientApi.get(`/servers/${safeId}/files/contents`, {
      params: { file: safeFile },
      responseType: 'text',
      transformResponse: [(raw) => raw],
    })
  );
  const text = typeof data === 'string' ? data : String(data ?? '');
  assertTextContent(text);
  return text;
}

async function writeFileContents(identifier, file, content) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeFile = assertSafePath(file);
  assertEditableFilePath(safeFile);
  const text = typeof content === 'string' ? content : String(content ?? '');
  assertTextContent(text);
  if (Buffer.byteLength(text, 'utf8') > MAX_FILE_CONTENT_BYTES) {
    throw AppError.badRequest('File content exceeds maximum editor limit', 'ERR_FILE_TOO_LARGE');
  }
  await executeClientRequest(
    () =>
      clientApi.post(`/servers/${safeId}/files/write`, text, {
        params: { file: safeFile },
        headers: { 'Content-Type': 'text/plain' },
      }),
    { retries: 0 }
  );
  return true;
}

async function createFolder(identifier, root, name) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeRoot = assertSafePath(root, { defaultRoot: true });
  const safeName = assertSafeRelativeName(name);
  await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/files/create-folder`, { root: safeRoot, name: safeName }),
    { retries: 0 }
  );
  return true;
}

async function renameFiles(identifier, root, files) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeRoot = assertSafePath(root, { defaultRoot: true });
  const safeFiles = files.map((entry) => ({
    from: assertSafeRelativeName(entry.from),
    to: assertSafeRelativeName(entry.to),
  }));
  await executeClientRequest(
    () => clientApi.put(`/servers/${safeId}/files/rename`, { root: safeRoot, files: safeFiles }),
    { retries: 0 }
  );
  return true;
}

async function copyFile(identifier, location) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeLocation = assertSafePath(location);
  await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/files/copy`, { location: safeLocation }),
    { retries: 0 }
  );
  return true;
}

async function deleteFiles(identifier, root, files) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeRoot = assertSafePath(root, { defaultRoot: true });
  const safeFiles = files.map((name) => assertSafeRelativeName(name));
  await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/files/delete`, { root: safeRoot, files: safeFiles }),
    { retries: 0 }
  );
  return true;
}

async function compressFiles(identifier, root, files) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeRoot = assertSafePath(root, { defaultRoot: true });
  const safeFiles = files.map((name) => assertSafeRelativeName(name));
  const { data } = await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/files/compress`, { root: safeRoot, files: safeFiles }),
    { retries: 0 }
  );
  return normalizeFileObject(data);
}

async function decompressFile(identifier, root, file) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeRoot = assertSafePath(root, { defaultRoot: true });
  const safeFile = assertSafeRelativeName(file);
  await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/files/decompress`, { root: safeRoot, file: safeFile }),
    { retries: 0 }
  );
  return true;
}

async function chmodFiles(identifier, root, files) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeRoot = assertSafePath(root, { defaultRoot: true });
  const safeFiles = files.map((entry) => {
    const mode = String(entry.mode || '').trim();
    if (!/^[0-7]{3,4}$/.test(mode)) {
      throw AppError.badRequest('Invalid file mode', 'ERR_INVALID_FILE_MODE');
    }
    return {
      file: assertSafeRelativeName(entry.file),
      mode,
    };
  });
  await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/files/chmod`, { root: safeRoot, files: safeFiles }),
    { retries: 0 }
  );
  return true;
}

async function getDownloadUrl(identifier, file) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeFile = assertSafePath(file);
  const { data } = await executeClientRequest(
    () => clientApi.get(`/servers/${safeId}/files/download`, { params: { file: safeFile } }),
    { retries: 0 }
  );
  return { url: data?.attributes?.url || '' };
}

async function getUploadUrl(identifier) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(
    () => clientApi.get(`/servers/${safeId}/files/upload`),
    { retries: 0 }
  );
  return { url: data?.attributes?.url || '' };
}

async function pullFile(identifier, { url, directory = '/', filename, useHeader = true, foreground = false }) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const cleanId = safeId.replace(/[^a-zA-Z0-9-]/g, '');
  if (!cleanId || cleanId !== safeId) {
    throw AppError.badRequest('Invalid server identifier', 'ERR_INVALID_SERVER_IDENTIFIER');
  }
  const safeUrl = await assertSafeHttpUrlAsync(url);
  const parsedSafeUrl = new URL(safeUrl);
  if (parsedSafeUrl.protocol !== 'http:' && parsedSafeUrl.protocol !== 'https:') {
    throw AppError.badRequest('Disallowed URL target', 'ERR_INVALID_PULL_URL');
  }
  const safeDir = assertSafePath(directory, { defaultRoot: true });
  const payload = {
    url: parsedSafeUrl.toString(),
    directory: safeDir,
    use_header: Boolean(useHeader),
    foreground: Boolean(foreground),
  };
  if (filename) {
    payload.filename = assertSafeRelativeName(filename);
  }
  await executeClientRequest(
    () => clientApi.post(`/servers/${cleanId}/files/pull`, payload),
    { retries: 0 }
  );
  return true;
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
  pullFile,
};
