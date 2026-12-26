const {
  assertClientApiConfigured,
  assertValidIdentifier,
  assertSafeResourceId,
  assertSafeIntId,
  clientApi,
  executeClientRequest,
} = require('./core');

function normalizeDatabase(entry) {
  const attrs = entry?.attributes || entry || {};
  const host = attrs.host || {};
  const password = attrs.relationships?.password?.attributes?.password || null;
  return {
    id: attrs.id || '',
    host: host.address || '',
    port: Number(host.port || 3306),
    name: attrs.name || '',
    username: attrs.username || '',
    connectionsFrom: attrs.connections_from || '%',
    maxConnections: Number(attrs.max_connections || 0),
    password,
  };
}

function normalizeAllocation(entry) {
  const attrs = entry?.attributes || entry || {};
  return {
    id: Number(attrs.id || 0),
    ip: attrs.ip || '',
    ipAlias: attrs.ip_alias || null,
    port: Number(attrs.port || 0),
    notes: attrs.notes || '',
    isDefault: Boolean(attrs.is_default),
  };
}

function normalizeVariable(entry) {
  const attrs = entry?.attributes || entry || {};
  return {
    name: attrs.name || '',
    description: attrs.description || '',
    envVariable: attrs.env_variable || '',
    defaultValue: attrs.default_value ?? '',
    serverValue: attrs.server_value ?? '',
    isEditable: Boolean(attrs.is_editable),
    rules: attrs.rules || '',
  };
}

async function listDatabases(identifier) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(() =>
    clientApi.get(`/servers/${safeId}/databases`, { params: { include: 'password' } })
  );
  return (data?.data || []).map(normalizeDatabase);
}

async function createDatabase(identifier, { database, remote = '%' }) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/databases`, { database: String(database).trim(), remote: String(remote).trim() }),
    { retries: 0 }
  );
  return normalizeDatabase(data);
}

async function rotateDatabasePassword(identifier, databaseId) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeDb = assertSafeResourceId(databaseId, 'ERR_INVALID_DATABASE_ID');
  const { data } = await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/databases/${safeDb}/rotate-password`),
    { retries: 0 }
  );
  return normalizeDatabase(data);
}

async function deleteDatabase(identifier, databaseId) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeDb = assertSafeResourceId(databaseId, 'ERR_INVALID_DATABASE_ID');
  await executeClientRequest(
    () => clientApi.delete(`/servers/${safeId}/databases/${safeDb}`),
    { retries: 0 }
  );
  return true;
}

async function listAllocations(identifier) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(() => clientApi.get(`/servers/${safeId}/network/allocations`));
  return (data?.data || []).map(normalizeAllocation);
}

async function assignAllocation(identifier) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/network/allocations`),
    { retries: 0 }
  );
  return normalizeAllocation(data);
}

async function setAllocationNotes(identifier, allocationId, notes) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeAlloc = assertSafeIntId(allocationId, 'ERR_INVALID_ALLOCATION_ID');
  const { data } = await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/network/allocations/${safeAlloc}`, { notes: String(notes || '') }),
    { retries: 0 }
  );
  return normalizeAllocation(data);
}

async function setPrimaryAllocation(identifier, allocationId) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeAlloc = assertSafeIntId(allocationId, 'ERR_INVALID_ALLOCATION_ID');
  const { data } = await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/network/allocations/${safeAlloc}/primary`),
    { retries: 0 }
  );
  return normalizeAllocation(data);
}

async function deleteAllocation(identifier, allocationId) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeAlloc = assertSafeIntId(allocationId, 'ERR_INVALID_ALLOCATION_ID');
  await executeClientRequest(
    () => clientApi.delete(`/servers/${safeId}/network/allocations/${safeAlloc}`),
    { retries: 0 }
  );
  return true;
}

async function getStartup(identifier) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(() => clientApi.get(`/servers/${safeId}/startup`));
  const meta = data?.meta || {};
  return {
    startupCommand: meta.startup_command || '',
    rawStartupCommand: meta.raw_startup_command || '',
    dockerImages: meta.docker_images && typeof meta.docker_images === 'object' ? meta.docker_images : {},
    variables: (data?.data || []).map(normalizeVariable),
  };
}

async function updateStartupVariable(identifier, { key, value }) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(
    () => clientApi.put(`/servers/${safeId}/startup/variable`, { key: String(key).trim(), value: String(value ?? '') }),
    { retries: 0 }
  );
  return normalizeVariable(data);
}

module.exports = {
  listDatabases,
  createDatabase,
  rotateDatabasePassword,
  deleteDatabase,
  listAllocations,
  assignAllocation,
  setAllocationNotes,
  setPrimaryAllocation,
  deleteAllocation,
  getStartup,
  updateStartupVariable,
};
