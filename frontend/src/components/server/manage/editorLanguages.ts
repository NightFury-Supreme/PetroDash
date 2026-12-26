import type { Extension } from '@codemirror/state';
import { LanguageDescription } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import type { ServerFileEntry } from '@/hooks/server/manage';
import { getFileExtension } from './fileManagerUtils';

export const PLAIN_LANGUAGE = 'plain';
export const MAX_EDITOR_FILE_BYTES = 900000;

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

const EDITABLE_MIME_TYPES = new Set([
  'application/json',
  'application/ld+json',
  'application/xml',
  'application/javascript',
  'application/x-javascript',
  'application/ecmascript',
  'application/typescript',
  'application/yaml',
  'application/x-yaml',
  'application/toml',
  'application/x-toml',
  'application/x-sh',
  'application/x-shellscript',
  'application/x-csh',
  'application/sql',
  'application/graphql',
  'application/x-httpd-php',
  'application/x-python',
  'application/x-ruby',
  'application/x-perl',
  'application/x-lua',
  'application/xhtml+xml',
  'application/svg+xml',
  'image/svg+xml',
  'inode/x-empty',
  'application/x-empty',
  'application/empty',
]);

const PLAIN_TEXT_EXTENSIONS = new Set(['txt', 'log', 'csv', 'tsv', 'md', 'markdown', 'rst']);

const FILENAME_LANGUAGE_ALIASES: Array<[RegExp, string]> = [
  [/^\.env(\..+)?$/i, 'Properties files'],
  [/^\.(gitignore|gitattributes|dockerignore|npmignore|editorconfig|htaccess|envrc)$/i, 'Properties files'],
  [/^docker-compose(\..+)?\.ya?ml$/i, 'YAML'],
  [/^compose(\..+)?\.ya?ml$/i, 'YAML'],
  [/^dockerfile(\..+)?$/i, 'Dockerfile'],
  [/^makefile(\..+)?$/i, 'Shell'],
  [/^cmakelists\.txt$/i, 'CMake'],
  [/^caddyfile$/i, 'Nginx'],
  [/^nginx(\..+)?\.conf$/i, 'Nginx'],
  [/^\.(bashrc|bash_profile|zshrc|profile|ashrc)$/i, 'Shell'],
  [/^server\.properties$/i, 'Properties files'],
  [/^bukkit\.yml$|^spigot\.yml$|^paper.*\.yml$|^purpur\.yml$/i, 'YAML'],
  [/^velocity\.toml$|^waterfall\.yml$/i, 'TOML'],
];

const EXTENSION_LANGUAGE_ALIASES: Record<string, string> = {
  properties: 'Properties files',
  conf: 'Properties files',
  cfg: 'Properties files',
  ini: 'Properties files',
  lang: 'Properties files',
  inf: 'Properties files',
  service: 'Properties files',
  socket: 'Properties files',
  timer: 'Properties files',
  env: 'Properties files',
  jsonc: 'JSON',
  json5: 'JSON',
  mcmeta: 'JSON',
  geojson: 'JSON',
  webmanifest: 'JSON',
  yml: 'YAML',
  yaml: 'YAML',
  toml: 'TOML',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  mts: 'TypeScript',
  cts: 'TypeScript',
  mcfunction: 'Shell',
  sh: 'Shell',
  bash: 'Shell',
  zsh: 'Shell',
  ash: 'Shell',
  fish: 'Shell',
  bat: 'Shell',
  cmd: 'Shell',
  ps1: 'PowerShell',
  psm1: 'PowerShell',
  psd1: 'PowerShell',
  sk: 'Python',
  skript: 'Python',
  luau: 'Lua',
  gradle: 'Groovy',
  kts: 'Kotlin',
  kt: 'Kotlin',
  mdx: 'Markdown',
  svg: 'XML',
  plist: 'XML',
  csproj: 'XML',
  pom: 'XML',
  tf: 'Shell',
  tfvars: 'Properties files',
  prisma: 'TypeScript',
  astro: 'HTML',
  vue: 'HTML',
  svelte: 'HTML',
  dockerfile: 'Dockerfile',
  csv: 'Plain Text',
  tsv: 'Plain Text',
  log: 'Plain Text',
  txt: 'Plain Text',
};

const descriptionByName = new Map<string, LanguageDescription>();
languages.forEach((lang) => {
  descriptionByName.set(lang.name, lang);
});

export interface EditorLanguageOption {
  value: string;
  label: string;
}

const cachedOptions: EditorLanguageOption[] = [
  { value: PLAIN_LANGUAGE, label: 'Plain Text' },
  ...[...languages]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((lang) => ({ value: lang.name, label: lang.name })),
];

export function getEditorLanguageOptions(): EditorLanguageOption[] {
  return cachedOptions;
}

export function detectLanguageId(filePath: string): string {
  const filename = filePath.split('/').pop() || filePath;
  const lowerName = filename.toLowerCase();

  for (const [pattern, targetName] of FILENAME_LANGUAGE_ALIASES) {
    if (pattern.test(lowerName) && descriptionByName.has(targetName)) {
      return targetName;
    }
  }

  const ext = getFileExtension(filename);
  if (ext && EXTENSION_LANGUAGE_ALIASES[ext]) {
    const mapped = EXTENSION_LANGUAGE_ALIASES[ext];
    if (mapped === 'Plain Text') return PLAIN_LANGUAGE;
    if (descriptionByName.has(mapped)) return mapped;
  }

  const matched = LanguageDescription.matchFilename(languages, filename);
  return matched ? matched.name : PLAIN_LANGUAGE;
}

export function isEditableFile(entry: Pick<ServerFileEntry, 'name' | 'isFile' | 'mimetype' | 'size'>): boolean {
  if (!entry.isFile) return false;
  const ext = getFileExtension(entry.name);
  if (ext && BINARY_EXTENSIONS.has(ext)) return false;

  const mime = String(entry.mimetype || '').split(';')[0].trim().toLowerCase();
  if (mime) {
    if (mime.startsWith('text/') || EDITABLE_MIME_TYPES.has(mime)) return true;
    if (mime !== 'application/octet-stream') return false;
  }

  if (entry.size === 0) return true;
  if (ext && PLAIN_TEXT_EXTENSIONS.has(ext)) return true;
  return detectLanguageId(entry.name) !== PLAIN_LANGUAGE;
}

export async function loadLanguageExtension(languageId: string): Promise<Extension | null> {
  if (!languageId || languageId === PLAIN_LANGUAGE) return null;
  const desc = descriptionByName.get(languageId);
  if (!desc) return null;
  const support = await desc.load();
  return support;
}

export function hasBinaryContent(text: string): boolean {
  const sampleLength = Math.min(text.length, 8192);
  for (let i = 0; i < sampleLength; i += 1) {
    if (text.charCodeAt(i) === 0) return true;
  }
  return false;
}
