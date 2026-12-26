const { z } = require('zod');
const { MAX_FILE_PATH_LENGTH, MAX_FILE_CONTENT_BYTES } = require('../../../services/pterodactylClient');

const safePathSchema = z.string().trim().min(1).max(MAX_FILE_PATH_LENGTH);
const safeNameSchema = z.string().trim().min(1).max(255);
const permissionSchema = z.string().trim().regex(/^[a-z]+\.[a-z-]+$/);
const cronFieldSchema = z.string().trim().min(1).max(32).regex(/^[0-9*/,\-]+$/);

const renameServerSchema = z.object({
  name: z.string().trim().min(1).max(100).regex(/^[a-zA-Z0-9\s\-_]+$/, 'ERR_SERVER_NAME_INVALID'),
  description: z.string().max(500).optional(),
});

const dockerImageSchema = z.object({
  dockerImage: z.string().trim().min(1).max(255),
});

const activityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(50).default(25),
});

const filesListQuerySchema = z.object({
  directory: z.string().max(MAX_FILE_PATH_LENGTH).optional().default('/'),
});

const filePathQuerySchema = z.object({
  file: safePathSchema,
});

const writeFileSchema = z.object({
  file: safePathSchema,
  content: z.string().refine((val) => Buffer.byteLength(val, 'utf8') <= MAX_FILE_CONTENT_BYTES, 'ERR_FILE_TOO_LARGE'),
});

const createFolderSchema = z.object({
  root: z.string().max(MAX_FILE_PATH_LENGTH).optional().default('/'),
  name: safeNameSchema,
});

const renameFilesSchema = z.object({
  root: z.string().max(MAX_FILE_PATH_LENGTH).optional().default('/'),
  files: z.array(z.object({ from: safeNameSchema, to: safeNameSchema })).min(1).max(50),
});

const copyFileSchema = z.object({
  location: safePathSchema,
});

const filesListBodySchema = z.object({
  root: z.string().max(MAX_FILE_PATH_LENGTH).optional().default('/'),
  files: z.array(safeNameSchema).min(1).max(100),
});

const decompressFileSchema = z.object({
  root: z.string().max(MAX_FILE_PATH_LENGTH).optional().default('/'),
  file: safeNameSchema,
});

const chmodFilesSchema = z.object({
  root: z.string().max(MAX_FILE_PATH_LENGTH).optional().default('/'),
  files: z.array(z.object({ file: safeNameSchema, mode: z.string().regex(/^[0-7]{3,4}$/) })).min(1).max(50),
});

const pullFileSchema = z.object({
  url: z.string().trim().min(1).max(1024),
  directory: z.string().max(MAX_FILE_PATH_LENGTH).optional().default('/'),
  filename: safeNameSchema.optional(),
  useHeader: z.boolean().optional().default(true),
  foreground: z.boolean().optional().default(false),
});

const createBackupSchema = z.object({
  name: z.string().trim().max(191).optional(),
  ignored: z.string().max(2000).optional(),
  isLocked: z.boolean().optional().default(false),
});

const restoreBackupSchema = z.object({
  truncate: z.boolean().optional().default(false),
});

const createDatabaseSchema = z.object({
  database: z.string().trim().min(1).max(48).regex(/^[a-zA-Z0-9_]+$/),
  remote: z.string().trim().min(1).max(255).default('%'),
});

const allocationNotesSchema = z.object({
  notes: z.string().trim().min(1).max(256),
});

const startupVariableSchema = z.object({
  key: z.string().trim().min(1).max(100).regex(/^[A-Z0-9_]+$/),
  value: z.string().max(2000),
});

const scheduleSchema = z.object({
  name: z.string().trim().min(1).max(191),
  minute: cronFieldSchema,
  hour: cronFieldSchema,
  dayOfMonth: cronFieldSchema,
  month: cronFieldSchema,
  dayOfWeek: cronFieldSchema,
  onlyWhenOnline: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
});

const scheduleTaskSchema = z.object({
  action: z.enum(['command', 'power', 'backup']),
  payload: z.string().max(2000).default(''),
  timeOffset: z.coerce.number().int().min(0).max(900).default(0),
  continueOnFailure: z.boolean().optional().default(false),
});

const searchSubusersQuerySchema = z.object({
  q: z.string().trim().min(1).max(255),
});

const createSubuserSchema = z.union([
  z.object({
    email: z.string().trim().min(1).max(255),
    permissions: z.array(permissionSchema).min(1).max(60),
  }),
  z.object({
    users: z.array(z.string().trim().min(1).max(255)).min(1).max(20),
    permissions: z.array(permissionSchema).min(1).max(60),
  }),
]);

const updateSubuserSchema = z.object({
  permissions: z.array(permissionSchema).min(1).max(60),
});

module.exports = {
  renameServerSchema,
  dockerImageSchema,
  activityQuerySchema,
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
  createBackupSchema,
  restoreBackupSchema,
  createDatabaseSchema,
  allocationNotesSchema,
  startupVariableSchema,
  scheduleSchema,
  scheduleTaskSchema,
  searchSubusersQuerySchema,
  createSubuserSchema,
  updateSubuserSchema,
};
