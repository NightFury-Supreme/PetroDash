const billingService = require('./billing.service');
const {
  quoteSchema,
  transactionsQuerySchema,
  convertServerModeSchema,
  serverIdParamSchema,
} = require('./billing.schema');
const { extractUserId, setPrivateNoCache } = require('../../utils/controllerHelpers');
const { writeAudit } = require('../../middleware/audit');
const AppError = require('../../utils/AppError');

async function getConfig(_req, res, next) {
  try {
    setPrivateNoCache(res);
    return res.json(await billingService.getPublicBillingConfig());
  } catch (err) {
    next(err);
  }
}

async function getQuote(req, res, next) {
  try {
    const parsed = quoteSchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid quote parameters', 'ERR_INVALID_PAYLOAD', parsed.error.flatten());
    }
    setPrivateNoCache(res);
    return res.json(await billingService.getBillingQuote(parsed.data));
  } catch (err) {
    next(err);
  }
}

async function getSummary(req, res, next) {
  try {
    const userId = extractUserId(req);
    setPrivateNoCache(res);
    return res.json(await billingService.getBillingSummary(userId));
  } catch (err) {
    next(err);
  }
}

async function getTransactions(req, res, next) {
  try {
    const parsed = transactionsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid query parameters', 'ERR_INVALID_QUERY_PARAMS', parsed.error.flatten());
    }
    const userId = extractUserId(req);
    setPrivateNoCache(res);
    return res.json(await billingService.getCoinTransactions(userId, parsed.data));
  } catch (err) {
    next(err);
  }
}

async function getAdminOverview(_req, res, next) {
  try {
    setPrivateNoCache(res);
    return res.json(await billingService.getAdminBillingOverview());
  } catch (err) {
    next(err);
  }
}

async function convertServerMode(req, res, next) {
  try {
    const parsedParams = serverIdParamSchema.safeParse(req.params);
    if (!parsedParams.success) {
      throw AppError.badRequest('Invalid server ID', 'ERR_INVALID_SERVER_ID');
    }
    const parsedBody = convertServerModeSchema.safeParse(req.body);
    if (!parsedBody.success) {
      throw AppError.badRequest('Invalid billing mode', 'ERR_INVALID_PAYLOAD', parsedBody.error.flatten());
    }
    const result = await billingService.adminConvertServerMode(parsedParams.data.id, parsedBody.data.mode);
    await writeAudit(req, 'admin.server.billing_mode', 'server', result.serverId, { mode: result.mode, hourlyRate: result.hourlyRate });
    setPrivateNoCache(res);
    return res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getConfig,
  getQuote,
  getSummary,
  getTransactions,
  getAdminOverview,
  convertServerMode,
};
