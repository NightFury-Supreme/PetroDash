const serverRuntimeService = require('./server.runtime.service');
const { powerActionSchema, commandSchema } = require('./server.schema');
const { auditServerAction } = require('./manage/manage.http');
const { formatCommandAudit } = require('./manage/manage.auditHelpers');
const { extractUserId, setPrivateNoCache } = require('../../utils/controllerHelpers');
const AppError = require('../../utils/AppError');

async function getCapabilities(_req, res, next) {
  try {
    setPrivateNoCache(res);
    return res.json(serverRuntimeService.getCapabilities());
  } catch (error) {
    next(error);
  }
}

async function getResources(req, res, next) {
  try {
    const userId = extractUserId(req);
    const data = await serverRuntimeService.getServerResources(userId, req.params.id);
    setPrivateNoCache(res);
    return res.json(data);
  } catch (error) {
    next(error);
  }
}

async function sendPower(req, res, next) {
  try {
    const parsed = powerActionSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(AppError.badRequest('Invalid power signal', 'ERR_INVALID_POWER_SIGNAL', parsed.error.flatten()));
    }
    const userId = extractUserId(req);
    const { server, result } = await serverRuntimeService.sendPowerAction(
      userId,
      req.params.id,
      parsed.data.signal
    );
    await auditServerAction(req, false, 'power', server, {
      signal: parsed.data.signal,
    });
    setPrivateNoCache(res);
    return res.json(result);
  } catch (error) {
    next(error);
  }
}

async function sendCommand(req, res, next) {
  try {
    const parsed = commandSchema.safeParse(req.body);
    if (!parsed.success) {
      return next(AppError.badRequest('Invalid server command', 'ERR_INVALID_COMMAND', parsed.error.flatten()));
    }
    const userId = extractUserId(req);
    const { server, result } = await serverRuntimeService.sendCommand(
      userId,
      req.params.id,
      parsed.data.command
    );
    await auditServerAction(req, false, 'command', server, {
      command: formatCommandAudit(parsed.data.command),
      commandLength: parsed.data.command.length,
    });
    setPrivateNoCache(res);
    return res.json(result);
  } catch (error) {
    next(error);
  }
}

async function getWebsocket(req, res, next) {
  try {
    if (req.user?.role !== 'admin') {
      return next(AppError.forbidden('Direct Wings websocket access is restricted to administrators', 'ERR_FORBIDDEN'));
    }
    const data = await serverRuntimeService.getAdminWebsocketCredentials(req.params.id);
    setPrivateNoCache(res);
    return res.json(data);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getCapabilities,
  getResources,
  sendPower,
  sendCommand,
  getWebsocket,
};
