const automationService = require('./manage.automation.service');
const {
  scheduleSchema,
  scheduleTaskSchema,
  searchSubusersQuerySchema,
  createSubuserSchema,
  updateSubuserSchema,
} = require('./manage.schemas');
const { parseOrThrow, makeAction, auditServerAction, sendNoCache } = require('./manage.http');
const { formatCommandAudit, formatCronExpression } = require('./manage.auditHelpers');

function createAutomationHandlers(isAdmin) {
  return {
    listSchedules: makeAction(isAdmin, async (_req, res, ctx) => {
      const { result } = await automationService.listSchedules(ctx);
      return sendNoCache(res, { data: result });
    }, 'schedule.read'),
    getSchedule: makeAction(isAdmin, async (req, res, ctx) => {
      const { result } = await automationService.getSchedule(ctx, req.params.scheduleId);
      return sendNoCache(res, result);
    }, 'schedule.read'),
    createSchedule: makeAction(isAdmin, async (req, res, ctx) => {
      const payload = parseOrThrow(scheduleSchema, req.body);
      const { server, result } = await automationService.createSchedule(ctx, payload);
      await auditServerAction(
        req,
        isAdmin,
        'schedule.create',
        server,
        {
          scheduleId: result.id,
          name: result.name,
          cron: formatCronExpression(payload),
          isActive: result.isActive,
          onlyWhenOnline: result.onlyWhenOnline,
        },
        201
      );
      return sendNoCache(res, result, 201);
    }, 'schedule.create'),
    updateSchedule: makeAction(isAdmin, async (req, res, ctx) => {
      const payload = parseOrThrow(scheduleSchema, req.body);
      const { server, result } = await automationService.updateSchedule(ctx, req.params.scheduleId, payload);
      await auditServerAction(req, isAdmin, 'schedule.update', server, {
        scheduleId: result.id,
        name: result.name,
        cron: formatCronExpression(payload),
        isActive: result.isActive,
        onlyWhenOnline: result.onlyWhenOnline,
      });
      return sendNoCache(res, result);
    }, 'schedule.update'),
    executeSchedule: makeAction(isAdmin, async (req, res, ctx) => {
      const { server } = await automationService.executeSchedule(ctx, req.params.scheduleId);
      await auditServerAction(req, isAdmin, 'schedule.execute', server, { scheduleId: Number(req.params.scheduleId) });
      return sendNoCache(res, { ok: true });
    }, 'schedule.update'),
    deleteSchedule: makeAction(isAdmin, async (req, res, ctx) => {
      const { server } = await automationService.deleteSchedule(ctx, req.params.scheduleId);
      await auditServerAction(req, isAdmin, 'schedule.delete', server, { scheduleId: Number(req.params.scheduleId) });
      return sendNoCache(res, { ok: true });
    }, 'schedule.delete'),
    createTask: makeAction(isAdmin, async (req, res, ctx) => {
      const payload = parseOrThrow(scheduleTaskSchema, req.body);
      const { server, result } = await automationService.createScheduleTask(ctx, req.params.scheduleId, payload);
      await auditServerAction(
        req,
        isAdmin,
        'schedule.task.create',
        server,
        {
          scheduleId: Number(req.params.scheduleId),
          taskId: result.id,
          action: payload.action,
          ...(payload.payload ? { payload: formatCommandAudit(payload.payload) } : {}),
          timeOffset: payload.timeOffset,
          continueOnFailure: payload.continueOnFailure,
        },
        201
      );
      return sendNoCache(res, result, 201);
    }, 'schedule.update'),
    updateTask: makeAction(isAdmin, async (req, res, ctx) => {
      const payload = parseOrThrow(scheduleTaskSchema, req.body);
      const { server, result } = await automationService.updateScheduleTask(
        ctx,
        req.params.scheduleId,
        req.params.taskId,
        payload
      );
      await auditServerAction(req, isAdmin, 'schedule.task.update', server, {
        scheduleId: Number(req.params.scheduleId),
        taskId: result.id,
        action: payload.action,
        ...(payload.payload ? { payload: formatCommandAudit(payload.payload) } : {}),
        timeOffset: payload.timeOffset,
        continueOnFailure: payload.continueOnFailure,
      });
      return sendNoCache(res, result);
    }, 'schedule.update'),
    deleteTask: makeAction(isAdmin, async (req, res, ctx) => {
      const { server } = await automationService.deleteScheduleTask(ctx, req.params.scheduleId, req.params.taskId);
      await auditServerAction(req, isAdmin, 'schedule.task.delete', server, {
        scheduleId: Number(req.params.scheduleId),
        taskId: Number(req.params.taskId),
      });
      return sendNoCache(res, { ok: true });
    }, 'schedule.update'),

    listSubusers: makeAction(isAdmin, async (_req, res, ctx) => {
      const { result } = await automationService.listSubusers(ctx);
      return sendNoCache(res, { data: result });
    }, 'user.read'),
    searchSubusers: makeAction(isAdmin, async (req, res, ctx) => {
      const { q } = parseOrThrow(searchSubusersQuerySchema, req.query, 'ERR_INVALID_QUERY_PARAMS');
      const { result } = await automationService.searchSubusers(ctx, q);
      return sendNoCache(res, { data: result });
    }, 'user.create'),
    createSubuser: makeAction(isAdmin, async (req, res, ctx) => {
      const payload = parseOrThrow(createSubuserSchema, req.body);
      const { server, result, batch } = await automationService.createSubuser(ctx, payload);
      if (!batch) {
        await auditServerAction(
          req,
          isAdmin,
          'subuser.create',
          server,
          {
            subuserId: result.uuid,
            email: result.email,
            permissions: payload.permissions,
            permissionCount: payload.permissions.length,
          },
          201
        );
        return sendNoCache(res, result, 201);
      }
      const { invited, failed } = result;
      const status = invited.length === 0 ? 400 : failed.length > 0 ? 207 : 201;
      if (invited.length > 0) {
        await auditServerAction(
          req,
          isAdmin,
          'subuser.create',
          server,
          {
            users: invited.map((u) => `${u.username} (${u.email})`),
            count: invited.length,
            permissions: payload.permissions,
            permissionCount: payload.permissions.length,
            ...(failed.length > 0 ? { failedCount: failed.length } : {}),
          },
          status
        );
      }
      if (status === 400) {
        return sendNoCache(
          res,
          {
            ...result,
            error: failed[0]?.code || 'ERR_CLIENT_API_FAILED',
            message: failed.map((f) => `${f.input}: ${f.error}`).join('; '),
          },
          400
        );
      }
      return sendNoCache(res, result, status);
    }, 'user.create'),
    getSubuser: makeAction(isAdmin, async (req, res, ctx) => {
      const { result } = await automationService.getSubuser(ctx, req.params.subuserId);
      return sendNoCache(res, result);
    }, 'user.read'),
    updateSubuser: makeAction(isAdmin, async (req, res, ctx) => {
      const payload = parseOrThrow(updateSubuserSchema, req.body);
      const { server, result } = await automationService.updateSubuser(ctx, req.params.subuserId, payload);
      await auditServerAction(req, isAdmin, 'subuser.update', server, {
        subuserId: req.params.subuserId,
        permissions: payload.permissions,
        permissionCount: payload.permissions.length,
      });
      return sendNoCache(res, result);
    }, 'user.update'),
    deleteSubuser: makeAction(isAdmin, async (req, res, ctx) => {
      const { server } = await automationService.deleteSubuser(ctx, req.params.subuserId);
      await auditServerAction(req, isAdmin, 'subuser.delete', server, { subuserId: req.params.subuserId });
      return sendNoCache(res, { ok: true });
    }, 'user.delete'),
  };
}

module.exports = { createAutomationHandlers };
