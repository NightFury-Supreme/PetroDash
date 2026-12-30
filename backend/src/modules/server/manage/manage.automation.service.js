const clientApi = require('../../../services/pterodactylClient');
const { publishEvent } = require('../../../lib/redis');
const AppError = require('../../../utils/AppError');
const { mapClientApiError, resolveManagedServer } = require('../server.runtime.helpers');
const {
  hasPermission,
  assertCanGrantPermissions,
  invalidateSubusersCache,
  invalidateUserServerLists,
  syncServerSubuserEmails,
} = require('../server.permissions');
const { disconnectSubuserClients } = require('../server.wsHub');
const { isAdminRole } = require('../../../lib/roles');
const { searchSubuserCandidates, resolveSubuserTarget } = require('./manage.subuserLookup');

function assertCanManageSubuserTarget(access, targetSubuser) {
  if (!access || access.role === 'admin' || access.role === 'owner') return;
  const targetPerms = Array.isArray(targetSubuser?.permissions) ? targetSubuser.permissions : [];
  const missing = targetPerms.filter((perm) => !hasPermission(access, perm));
  if (missing.length > 0) {
    throw AppError.forbidden(
      'You cannot manage a subuser with permissions that you do not hold',
      'ERR_SUBUSER_PRIVILEGE_ESCALATION'
    );
  }
}

async function revokeSubuserAccess(serverId, subuserUuid) {
  disconnectSubuserClients(serverId, subuserUuid);
  await publishEvent('ws:subuser:revoked', { serverId, subuserUuid });
}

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
const executeSchedule = async (ctx, scheduleId) => {
  const { server, identifier, access } = await resolveManagedServer({ ...ctx, allowSuspended: false });
  try {
    const result = await clientApi.executeSchedule(identifier, scheduleId);
    return { server, result, access };
  } catch (err) {
    const status = err?.response?.status;
    const errCode = err?.response?.data?.errors?.[0]?.code;
    if (status === 502 || errCode === 'DaemonConnectionException') {
      let state = null;
      let schedule = null;
      try {
        const [resources, sched] = await Promise.all([
          clientApi.getServerResources(identifier),
          clientApi.getSchedule(identifier, scheduleId),
        ]);
        state = resources?.currentState || null;
        schedule = sched || null;
      } catch (probeErr) {
        process.stderr.write(`[manage.automation] executeSchedule state probe failed: ${probeErr?.message || probeErr}\n`);
      }
      const hasCommandTask = Array.isArray(schedule?.tasks)
        && schedule.tasks.some((task) => task.action === 'command');
      if (state && state !== 'running' && hasCommandTask) {
        throw AppError.conflict(
          'Cannot execute schedule command tasks while the server is offline.',
          'ERR_SERVER_POWER_CONFLICT'
        );
      }
      if (state && state !== 'running' && !schedule?.onlyWhenOnline) {
        throw AppError.conflict(
          'Schedule cannot execute while the server is offline.',
          'ERR_SERVER_POWER_CONFLICT'
        );
      }
      if (state) {
        throw AppError.badRequest(
          'Server daemon rejected the schedule execution request.',
          'ERR_BAD_REQUEST'
        );
      }
    }
    throw mapClientApiError(err, 'ERR_CLIENT_API_FAILED');
  }
};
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
  const candidates = await searchSubuserCandidates({ server, isAdmin: isAdminRole(ctx.actorRole), query });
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
      const target = await resolveSubuserTarget(rawInput, server, { isAdmin: ctx.isAdmin });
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
    if (access.role === 'subuser') {
      const target = await clientApi.getSubuser(identifier, subuserUuid);
      assertCanManageSubuserTarget(access, target);
    }
    const result = await clientApi.updateSubuser(identifier, subuserUuid, payload);
    await invalidateSubusersCache(identifier);
    await revokeSubuserAccess(server.publicId, subuserUuid);
    await refreshSubuserState(server, identifier, result?.email ? [result.email] : []);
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
    if (access.role === 'subuser') {
      const target = await clientApi.getSubuser(identifier, subuserUuid);
      assertCanManageSubuserTarget(access, target);
    }
    const existingEmails = Array.isArray(server.subuserEmails) ? server.subuserEmails : [];
    const result = await clientApi.deleteSubuser(identifier, subuserUuid);
    await invalidateSubusersCache(identifier);
    await revokeSubuserAccess(server.publicId, subuserUuid);
    await refreshSubuserState(server, identifier, existingEmails);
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
