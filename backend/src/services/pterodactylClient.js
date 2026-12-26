const core = require('./pteroClient/core');
const runtime = require('./pteroClient/runtime');
const files = require('./pteroClient/files');
const backups = require('./pteroClient/backups');
const resources = require('./pteroClient/resources');
const automation = require('./pteroClient/automation');

module.exports = {
  POWER_SIGNALS: core.POWER_SIGNALS,
  MAX_COMMAND_LENGTH: core.MAX_COMMAND_LENGTH,
  MAX_FILE_PATH_LENGTH: core.MAX_FILE_PATH_LENGTH,
  MAX_FILE_CONTENT_BYTES: core.MAX_FILE_CONTENT_BYTES,
  isClientApiConfigured: core.isClientApiConfigured,
  getClientApiStatus: core.getClientApiStatus,
  assertValidIdentifier: core.assertValidIdentifier,
  assertSafePath: core.assertSafePath,
  ...runtime,
  ...files,
  ...backups,
  ...resources,
  ...automation,
};
