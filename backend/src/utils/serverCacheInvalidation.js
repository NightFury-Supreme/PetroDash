const { deleteCache } = require('../lib/redis');
const { bumpCacheVersions } = require('./cacheVersion');

async function invalidateServerCaches({
  userId = null,
  publicServerId = null,
  eggId = null,
  locationId = null,
} = {}) {
  const ops = [];
  const versionNamespaces = ['api:admin:servers'];

  if (publicServerId) {
    versionNamespaces.push(`server:detail:${publicServerId}`);
    ops.push(
      deleteCache(`api:admin:server:${publicServerId}`),
      deleteCache(`server:runtime:${publicServerId}`)
    );
  }

  if (eggId) {
    ops.push(
      deleteCache(`admin:egg:${eggId}`),
      deleteCache('eggs:counts'),
      deleteCache('admin:eggs:with-count'),
      deleteCache('admin:eggs:categories')
    );
  }

  if (locationId) {
    ops.push(
      deleteCache(`admin:location:${locationId}`),
      deleteCache('api:locations'),
      deleteCache('admin:locations')
    );
  }

  if (eggId || locationId) {
    versionNamespaces.push('admin:users:list');
  }

  if (userId) {
    const uStr = String(userId);
    versionNamespaces.push(
      `api:servers:${uStr}`,
      `user:billing:${uStr}`,
      `admin:users:detail:${uStr}`,
      `admin:users:activity:${uStr}`,
      `user:activity:${uStr}`
    );
    ops.push(
      deleteCache(`user:${uStr}:profile`),
      deleteCache(`user:${uStr}:plans`),
      deleteCache(`server:usage:${uStr}`)
    );
  }

  ops.push(bumpCacheVersions(versionNamespaces));
  await Promise.all(ops);
}

module.exports = { invalidateServerCaches };
