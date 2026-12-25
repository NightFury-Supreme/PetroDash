const clientApi = require('../../../services/pterodactylClient');
const AppError = require('../../../utils/AppError');
const { mapClientApiError, resolveManagedServer } = require('../server.runtime.helpers');
const {
  assertCanGrantPermissions,
  invalidateSubusersCache,
  invalidateUserServerLists,
  syncServerSubuserEmails,
} = require('../server.permissions');
const { disconnectSubuserClients } = require('../server.wsHub');
const { searchSubuserCandidates, resolveSubuserTarget } = require('./manage.subuserLookup');

async function callAutomation(ctx, allowSuspended, fn) {
  const { server, identifier, access } = await resolveManagedServer({ ...ctx, allowSuspended });
  try {
    const result = await fn(identifier, server, access);
    return { server, result, access };
  } catch (err) {
    throw mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
  }
}

async function refreshSubuserState(server, identifier, extraEmails = []) {
  await invalidateSubusersCache(identifier);
  const current = await clientApi.listSubusers(identifier);
  const emails = await syncServerSubuserEmails(server._id, current);
  await invalidateUserServerLists([...emails, ...extraEmails]);
}

const listSchedules = (ctx) =>
  callAutomation(ctx, ctx.isAdmin, (id) => clientApi.listSchedules(id));
const getSchedule = (ctx, scheduleId) =>
  callAutomation(ctx, ctx.isAdmin, (id) => clientApi.getSchedule(id, scheduleId));
const createSchedule = (ctx, payload) =>
  callAutomation(ctx, false, (id) => clientApi.createSchedule(id, payload));
const updateSchedule = (ctx, scheduleId, payload) =>
  callAutomation(ctx, false, (id) => clientApi.updateSchedule(id, scheduleId, payload));
const executeSchedule = (ctx, scheduleId) =>
  callAutomation(ctx, false, (id) => clientApi.executeSchedule(id, scheduleId));
const deleteSchedule = (ctx, scheduleId) =>
  callAutomation(ctx, false, (id) => clientApi.deleteSchedule(id, scheduleId));
const createScheduleTask = (ctx, scheduleId, payload) =>
  callAutomation(ctx, false, (id) => clientApi.createScheduleTask(id, scheduleId, payload));
const updateScheduleTask = (ctx, scheduleId, taskId, payload) =>
  callAutomation(ctx, false, (id) => clientApi.updateScheduleTask(id, scheduleId, taskId, payload));
const deleteScheduleTask = (ctx, scheduleId, taskId) =>
  callAutomation(ctx, false, (id) => clientApi.deleteScheduleTask(id, scheduleId, taskId));

const listSubusers = (ctx) =>
  callAutomation(ctx, ctx.isAdmin, async (id, server) => {
    const list = await clientApi.listSubusers(id);
    await syncServerSubuserEmails(server._id, list);
    return list;
  });

const searchSubusers = async (ctx, query) => {
  const { server } = await resolveManagedServer({ ...ctx, allowSuspended: false });
  const candidates = await searchSubuserCandidates({ server, isAdmin: ctx.isAdmin, query });
  return { server, result: candidates };
};

const createSubuser = async (ctx, payload) => {
  const { server, identifier, access } = await resolveManagedServer({ ...ctx, allowSuspended: false });
  assertCanGrantPermissions(access, payload.permissions);

  const rawList = Array.isArray(payload.users) ? payload.users : [payload.email];
  const isBatch = Array.isArray(payload.users);
  const seenEmails = new Set();
  const invited = [];
  const failed = [];

  for (const rawInput of rawList) {
    try {
      const target = await resolveSubuserTarget(rawInput, server);
      const emailKey = target.email.toLowerCase();
      if (seenEmails.has(emailKey)) continue;
      seenEmails.add(emailKey);
      const created = await clientApi.createSubuser(identifier, {
        email: target.email,
        permissions: payload.permissions,
      });
      invited.push({ ...created, username: created.username || target.username });
    } catch (err) {
      const mapped = mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
      if (!isBatch || rawList.length === 1) {
        throw mapped;
      }
      failed.push({
        input: rawInput,
        error: mapped.message || 'ERR_CLIENT_API_FAILED',
        code: mapped.code || 'ERR_CLIENT_API_FAILED',
      });
    }
  }

  if (invited.length > 0) {
    await refreshSubuserState(server, identifier, invited.map((u) => u.email));
  }

  if (!isBatch) {
    return { server, result: invited[0], batch: false };
  }
  return { server, result: { invited, failed }, batch: true };
};

const getSubuser = (ctx, subuserUuid) =>
  callAutomation(ctx, ctx.isAdmin, (id) => clientApi.getSubuser(id, subuserUuid));

const updateSubuser = async (ctx, subuserUuid, payload) => {
  const { server, identifier, access } = await resolveManagedServer({ ...ctx, allowSuspended: false });
  if (access.role === 'subuser' && access.subuserUuid && access.subuserUuid === subuserUuid) {
    throw AppError.forbidden('You cannot modify your own permissions', 'ERR_CANNOT_EDIT_SELF_PERMISSIONS');
  }
  assertCanGrantPermissions(access, payload.permissions);
  try {
    const result = await clientApi.updateSubuser(identifier, subuserUuid, payload);
    await refreshSubuserState(server, identifier, result?.email ? [result.email] : []);
    disconnectSubuserClients(server.publicId, subuserUuid);
    return { server, result };
  } catch (err) {
    throw mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
  }
};

const deleteSubuser = async (ctx, subuserUuid) => {
  const { server, identifier, access } = await resolveManagedServer({ ...ctx, allowSuspended: false });
  if (access.role === 'subuser' && access.subuserUuid && access.subuserUuid === subuserUuid) {
    throw AppError.forbidden('You cannot remove yourself from this server', 'ERR_CANNOT_EDIT_SELF_PERMISSIONS');
  }
  try {
    const existingEmails = Array.isArray(server.subuserEmails) ? server.subuserEmails : [];
    const result = await clientApi.deleteSubuser(identifier, subuserUuid);
    await refreshSubuserState(server, identifier, existingEmails);
    disconnectSubuserClients(server.publicId, subuserUuid);
    return { server, result };
  } catch (err) {
    throw mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
  }
};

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
  searchSubusers,
  createSubuser,
  getSubuser,
  updateSubuser,
  deleteSubuser,
};
