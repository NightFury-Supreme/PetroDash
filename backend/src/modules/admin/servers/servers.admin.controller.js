const Location = require('../../../models/Location');
const Egg = require('../../../models/Egg');
const serversAdminService = require('./servers.admin.service');
const { adminRenewServer } = require('./servers.admin.renewal.service');
const AppError = require('../../../utils/AppError');
const { setPrivateNoCache } = require('../../../utils/controllerHelpers');
const {
  serverIdParamSchema,
  serverListQuerySchema,
  serverQueueQuerySchema,
  clearQueueQuerySchema,
  updateServerSchema,
  deleteServerQuerySchema,
  adminRenewServerSchema,
  suspendServerSchema,
} = require('./servers.admin.schema');

const listServers = async (req, res, next) => {
  try {
    const parsedQuery = serverListQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      throw new AppError('Invalid query parameters', 400, 'ERR_INVALID_QUERY_PARAMS');
    }
    const result = await serversAdminService.listServers(parsedQuery.data);
    setPrivateNoCache(res);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const listQueuedServers = async (req, res, next) => {
  try {
    const parsedQuery = serverQueueQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      throw new AppError('Invalid query parameters', 400, 'ERR_INVALID_QUERY_PARAMS');
    }
    const result = await serversAdminService.listQueuedServers(parsedQuery.data);
    setPrivateNoCache(res);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const clearQueue = async (req, res, next) => {
  try {
    const parsedQuery = clearQueueQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      throw new AppError('Invalid query parameters', 400, 'ERR_INVALID_QUERY_PARAMS');
    }
    const result = await serversAdminService.clearQueue(parsedQuery.data, req);
    res.json({ success: result.success, count: result.count, message: result.message });
  } catch (error) {
    next(error);
  }
};

const getServerDetails = async (req, res, next) => {
  try {
    const parsedParams = serverIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      throw new AppError('Invalid server ID format', 400, 'ERR_INVALID_ID');
    }
    const result = await serversAdminService.getServerDetails(parsedParams.data.id, req);
    setPrivateNoCache(res);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const updateServer = async (req, res, next) => {
  try {
    const parsedParams = serverIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      throw new AppError('Invalid server ID format', 400, 'ERR_INVALID_ID');
    }

    const parsedBody = updateServerSchema.safeParse(req.body);
    if (!parsedBody.success) {
      throw new AppError('Validation failed', 400, 'ERR_VALIDATION_FAILED');
    }

    const { limits, name } = parsedBody.data;
    if (!limits) {
      throw new AppError('Limits are required', 400, 'ERR_LIMITS_REQUIRED');
    }

    const { server } = await serversAdminService.updateServer(parsedParams.data.id, { limits, name }, req);
    res.json(server);
  } catch (error) {
    next(error);
  }
};

const deleteServer = async (req, res, next) => {
  try {
    const parsedParams = serverIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      throw new AppError('Invalid server ID format', 400, 'ERR_INVALID_ID');
    }

    const parsedQuery = deleteServerQuerySchema.safeParse(req.query);
    const isForce = parsedQuery.success ? (parsedQuery.data.force ?? true) : true;

    await serversAdminService.deleteServer(parsedParams.data.id, isForce, req);
    res.json({ message: 'Server deleted successfully.' });
  } catch (error) {
    next(error);
  }
};

const suspendServer = async (req, res, next) => {
  try {
    const parsedParams = serverIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      throw new AppError('Invalid server ID format', 400, 'ERR_INVALID_ID');
    }

    const parsedBody = suspendServerSchema.safeParse(req.body);
    if (!parsedBody.success) {
      throw new AppError('Validation failed', 400, 'ERR_VALIDATION_FAILED');
    }

    const result = await serversAdminService.suspendServer(parsedParams.data.id, parsedBody.data, req);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const unsuspendServer = async (req, res, next) => {
  try {
    const parsedParams = serverIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      throw new AppError('Invalid server ID format', 400, 'ERR_INVALID_ID');
    }

    const result = await serversAdminService.unsuspendServer(parsedParams.data.id, req);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const renewServer = async (req, res, next) => {
  try {
    const parsedParams = serverIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      throw new AppError('Invalid server ID format', 400, 'ERR_INVALID_ID');
    }
    const parsedBody = adminRenewServerSchema.safeParse(req.body || {});
    if (!parsedBody.success) {
      throw new AppError('Validation failed', 400, 'ERR_VALIDATION_FAILED');
    }
    const result = await adminRenewServer(req, parsedParams.data.id, parsedBody.data);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const getFilterOptions = async (_req, res, next) => {
  try {
    const [locations, eggs] = await Promise.all([
      Location.find({}, 'publicId name flag').sort({ name: 1 }).lean(),
      Egg.find({}, 'publicId name icon').sort({ name: 1 }).lean(),
    ]);
    setPrivateNoCache(res);
    res.json({
      locations: locations.map((l) => ({ id: l.publicId, name: l.name, flag: l.flag || '' })),
      eggs: eggs.map((e) => ({ id: e.publicId, name: e.name, icon: e.icon || '' })),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  listServers,
  listQueuedServers,
  clearQueue,
  getFilterOptions,
  getServerDetails,
  updateServer,
  deleteServer,
  suspendServer,
  unsuspendServer,
  renewServer,
};
