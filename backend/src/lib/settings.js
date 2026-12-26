const Settings = require('../models/Settings');
const { getOrSetCache, deleteCache } = require('./redis');
const { decryptPathsOnObject } = require('./crypto');

async function getSettings() {
  const raw = await getOrSetCache(
    'global:settings',
    async () => {
      const doc = await Settings.findOne({}).lean();
      return doc || {};
    },
    300
  );
  if (!raw || typeof raw !== 'object') return {};
  return decryptPathsOnObject(raw);
}

async function clearSettingsCache() {
  await deleteCache('global:settings');
}

module.exports = { getSettings, clearSettingsCache };
