const {
  assertClientApiConfigured,
  assertValidIdentifier,
  assertSafeUuid,
  assertSafeIntId,
  clientApi,
  executeClientRequest,
} = require('./core');

function normalizeTask(entry) {
  const attrs = entry?.attributes || entry || {};
  return {
    id: Number(attrs.id || 0),
    sequenceId: Number(attrs.sequence_id || 0),
    action: attrs.action || 'command',
    payload: attrs.payload || '',
    timeOffset: Number(attrs.time_offset || 0),
    isQueued: Boolean(attrs.is_queued),
    continueOnFailure: Boolean(attrs.continue_on_failure),
    createdAt: attrs.created_at || null,
    updatedAt: attrs.updated_at || null,
  };
}

function normalizeSchedule(entry) {
  const attrs = entry?.attributes || entry || {};
  const cron = attrs.cron || {};
  const tasksRaw = attrs.relationships?.tasks?.data || [];
  return {
    id: Number(attrs.id || 0),
    name: attrs.name || '',
    cron: {
      dayOfWeek: cron.day_of_week || '*',
      dayOfMonth: cron.day_of_month || '*',
      month: cron.month || '*',
      hour: cron.hour || '*',
      minute: cron.minute || '*',
    },
    isActive: Boolean(attrs.is_active),
    isProcessing: Boolean(attrs.is_processing),
    onlyWhenOnline: Boolean(attrs.only_when_online),
    lastRunAt: attrs.last_run_at || null,
    nextRunAt: attrs.next_run_at || null,
    createdAt: attrs.created_at || null,
    updatedAt: attrs.updated_at || null,
    tasks: tasksRaw.map(normalizeTask),
  };
}

function normalizeSubuser(entry) {
  const attrs = entry?.attributes || entry || {};
  return {
    uuid: attrs.uuid || '',
    username: attrs.username || '',
    email: attrs.email || '',
    image: attrs.image || '',
    twoFactorEnabled: Boolean(attrs['2fa_enabled']),
    createdAt: attrs.created_at || null,
    permissions: Array.isArray(attrs.permissions) ? attrs.permissions : [],
  };
}

function buildSchedulePayload(input) {
  return {
    name: String(input.name).trim(),
    minute: String(input.minute).trim(),
    hour: String(input.hour).trim(),
    day_of_month: String(input.dayOfMonth).trim(),
    month: String(input.month).trim(),
    day_of_week: String(input.dayOfWeek).trim(),
    only_when_online: Boolean(input.onlyWhenOnline),
    is_active: Boolean(input.isActive),
  };
}

function buildTaskPayload(input) {
  return {
    action: String(input.action).trim(),
    payload: String(input.payload ?? ''),
    time_offset: Number(input.timeOffset || 0),
    continue_on_failure: Boolean(input.continueOnFailure),
  };
}

async function listSchedules(identifier) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(() => clientApi.get(`/servers/${safeId}/schedules`));
  return (data?.data || []).map(normalizeSchedule);
}

async function getSchedule(identifier, scheduleId) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeSchedule = assertSafeIntId(scheduleId, 'ERR_INVALID_SCHEDULE_ID');
  const { data } = await executeClientRequest(() => clientApi.get(`/servers/${safeId}/schedules/${safeSchedule}`));
  return normalizeSchedule(data);
}

async function createSchedule(identifier, input) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/schedules`, buildSchedulePayload(input)),
    { retries: 0 }
  );
  return normalizeSchedule(data);
}

async function updateSchedule(identifier, scheduleId, input) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeSchedule = assertSafeIntId(scheduleId, 'ERR_INVALID_SCHEDULE_ID');
  const { data } = await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/schedules/${safeSchedule}`, buildSchedulePayload(input)),
    { retries: 0 }
  );
  return normalizeSchedule(data);
}

async function executeSchedule(identifier, scheduleId) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeSchedule = assertSafeIntId(scheduleId, 'ERR_INVALID_SCHEDULE_ID');
  await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/schedules/${safeSchedule}/execute`),
    { retries: 0 }
  );
  return true;
}

async function deleteSchedule(identifier, scheduleId) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeSchedule = assertSafeIntId(scheduleId, 'ERR_INVALID_SCHEDULE_ID');
  await executeClientRequest(
    () => clientApi.delete(`/servers/${safeId}/schedules/${safeSchedule}`),
    { retries: 0 }
  );
  return true;
}

async function createScheduleTask(identifier, scheduleId, input) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeSchedule = assertSafeIntId(scheduleId, 'ERR_INVALID_SCHEDULE_ID');
  const { data } = await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/schedules/${safeSchedule}/tasks`, buildTaskPayload(input)),
    { retries: 0 }
  );
  return normalizeTask(data);
}

async function updateScheduleTask(identifier, scheduleId, taskId, input) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeSchedule = assertSafeIntId(scheduleId, 'ERR_INVALID_SCHEDULE_ID');
  const safeTask = assertSafeIntId(taskId, 'ERR_INVALID_TASK_ID');
  const { data } = await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/schedules/${safeSchedule}/tasks/${safeTask}`, buildTaskPayload(input)),
    { retries: 0 }
  );
  return normalizeTask(data);
}

async function deleteScheduleTask(identifier, scheduleId, taskId) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeSchedule = assertSafeIntId(scheduleId, 'ERR_INVALID_SCHEDULE_ID');
  const safeTask = assertSafeIntId(taskId, 'ERR_INVALID_TASK_ID');
  await executeClientRequest(
    () => clientApi.delete(`/servers/${safeId}/schedules/${safeSchedule}/tasks/${safeTask}`),
    { retries: 0 }
  );
  return true;
}

async function listSubusers(identifier) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(() => clientApi.get(`/servers/${safeId}/users`));
  return (data?.data || []).map(normalizeSubuser);
}

async function createSubuser(identifier, { email, permissions }) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const { data } = await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/users`, { email: String(email).trim(), permissions }),
    { retries: 0 }
  );
  return normalizeSubuser(data);
}

async function getSubuser(identifier, subuserUuid) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeUser = assertSafeUuid(subuserUuid, 'ERR_INVALID_SUBUSER_ID');
  const { data } = await executeClientRequest(() => clientApi.get(`/servers/${safeId}/users/${safeUser}`));
  return normalizeSubuser(data);
}

async function updateSubuser(identifier, subuserUuid, { permissions }) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeUser = assertSafeUuid(subuserUuid, 'ERR_INVALID_SUBUSER_ID');
  const { data } = await executeClientRequest(
    () => clientApi.post(`/servers/${safeId}/users/${safeUser}`, { permissions }),
    { retries: 0 }
  );
  return normalizeSubuser(data);
}

async function deleteSubuser(identifier, subuserUuid) {
  assertClientApiConfigured();
  const safeId = assertValidIdentifier(identifier);
  const safeUser = assertSafeUuid(subuserUuid, 'ERR_INVALID_SUBUSER_ID');
  await executeClientRequest(
    () => clientApi.delete(`/servers/${safeId}/users/${safeUser}`),
    { retries: 0 }
  );
  return true;
}

module.exports = {
  listSchedules,
  getSchedule,
  createSchedule,
  updateSchedule,
  executeSchedule,
  deleteSchedule,
  createScheduleTask,
  updateScheduleTask,
  deleteScheduleTask,
  listSubusers,
  createSubuser,
  getSubuser,
  updateSubuser,
  deleteSubuser,
};
