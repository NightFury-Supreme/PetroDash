const updatesService = require('./updates.service');
const { updateSettingsSchema, applyUpdateSchema } = require('./updates.schema');
const { setPrivateNoCache } = require('../../../utils/controllerHelpers');
const AppError = require('../../../utils/AppError');

exports.checkUpdates = async (req, res, next) => {
  try {
    const force = req.query.refresh === '1' || req.query.refresh === 'true' || req.query.force === '1';
    const result = await updatesService.checkUpdates({ force });
    if (force) {
      await updatesService.markCheck({ checkedAt: new Date(result.checkedAt) });
    }
    setPrivateNoCache(res);
    return res.json(result);
  } catch (error) {
    process.stderr.write(`[admin.updates] checkUpdates failed: ${error?.message || error}\n`);
    next(error?.isOperational ? error : AppError.internal('Failed to check for updates', 'ERR_UPDATES_CHECK_FAILED'));
  }
};

exports.getUpdateSettingsHandler = async (req, res, next) => {
  try {
    const data = await updatesService.getUpdateSettings();
    setPrivateNoCache(res);
    return res.json(data);
  } catch (error) {
    next(error);
  }
};

exports.updateUpdateSettingsHandler = async (req, res, next) => {
  try {
    const parsed = updateSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      throw AppError.badRequest('Invalid update settings payload', 'ERR_SETTINGS_VALIDATION_FAILED', parsed.error.flatten());
    }
    const data = await updatesService.updateUpdateSettings(parsed.data, req);
    setPrivateNoCache(res);
    return res.json(data);
  } catch (error) {
    next(error);
  }
};

exports.getUpdateStatusHandler = async (req, res, next) => {
  try {
    const data = await updatesService.getUpdateStatus();
    setPrivateNoCache(res);
    return res.json(data);
  } catch (error) {
    next(error);
  }
};

exports.applyUpdateHandler = async (req, res, next) => {
  try {
    const parsed = applyUpdateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw AppError.badRequest('Invalid update request payload', 'ERR_UPDATE_INVALID_VERSION', parsed.error.flatten());
    }
    const requestedBy = req.user?.username || req.user?.email || 'admin';
    const result = await updatesService.applyUpdate({
      targetVersion: parsed.data.targetVersion,
      source: 'manual',
      requestedBy,
      req,
    });
    setPrivateNoCache(res);
    return res.status(202).json(result);
  } catch (error) {
    next(error);
  }
};
