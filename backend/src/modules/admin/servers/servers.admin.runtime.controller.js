const serverRuntimeService = require('../../server/server.runtime.service');
const { powerActionSchema, commandSchema } = require('../../server/server.schema');
const { serverIdParamSchema } = require('./servers.admin.schema');
const { auditServerAction } = require('../../server/manage/manage.http');
const { formatCommandAudit } = require('../../server/manage/manage.auditHelpers');
const { setPrivateNoCache } = require('../../../utils/controllerHelpers');
const { assertStaffCanManageTarget } = require('../../../lib/roles');
const { findServerById } = require('../../server/server.runtime.helpers');
const AppError = require('../../../utils/AppError');

async function getServerResources(req, res, next) {
  try {
    const parsedParams = serverIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      return next(AppError.badRequest('Invalid server ID format', 'ERR_INVALID_ID'));
    }
    const targetServer = await findServerById(parsedParams.data.id);
    assertStaffCanManageTarget(req, targetServer.owner);
    const data = await serverRuntimeService.getAdminServerResources(parsedParams.data.id);
    setPrivateNoCache(res);
    return res.json(data);
  } catch (error) {
    next(error);
  }
}

async function sendServerPower(req, res, next) {
  try {
    const parsedParams = serverIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      return next(AppError.badRequest('Invalid server ID format', 'ERR_INVALID_ID'));
    }
    const parsedBody = powerActionSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return next(AppError.badRequest('Invalid power signal', 'ERR_INVALID_POWER_SIGNAL', parsedBody.error.flatten()));
    }
    const targetServer = await findServerById(parsedParams.data.id);
    assertStaffCanManageTarget(req, targetServer.owner);
    const { server, result } = await serverRuntimeService.sendAdminPowerAction(
      parsedParams.data.id,
      parsedBody.data.signal
    );
    await auditServerAction(req, true, 'power', server, {
      signal: parsedBody.data.signal,
    });
    setPrivateNoCache(res);
    return res.json(result);
  } catch (error) {
    next(error);
  }
}

async function sendServerCommand(req, res, next) {
  try {
    const parsedParams = serverIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      return next(AppError.badRequest('Invalid server ID format', 'ERR_INVALID_ID'));
    }
    const parsedBody = commandSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return next(AppError.badRequest('Invalid server command', 'ERR_INVALID_COMMAND', parsedBody.error.flatten()));
    }
    const { server, result } = await serverRuntimeService.sendAdminCommand(
      parsedParams.data.id,
      parsedBody.data.command
    );
    await auditServerAction(req, true, 'command', server, {
      command: formatCommandAudit(parsedBody.data.command),
      commandLength: parsedBody.data.command.length,
    });
    setPrivateNoCache(res);
    return res.json(result);
  } catch (error) {
    next(error);
  }
}

async function getServerWebsocket(req, res, next) {
  try {
    const parsedParams = serverIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      return next(AppError.badRequest('Invalid server ID format', 'ERR_INVALID_ID'));
    }
    const data = await serverRuntimeService.getAdminWebsocketCredentials(parsedParams.data.id);
    setPrivateNoCache(res);
    return res.json(data);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getServerResources,
  sendServerPower,
  sendServerCommand,
  getServerWebsocket,
};
