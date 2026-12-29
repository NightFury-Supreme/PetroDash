const earnService = require('./earn.service');
const { startEarnSchema, claimEarnSchema } = require('./earn.schema');
const { logUserActivity } = require('../../middleware/userActivity');
const { writeAudit } = require('../../middleware/audit');
const { extractUserId } = require('../../utils/controllerHelpers');
const AppError = require('../../utils/AppError');

class EarnController {
  async getStatus(req, res, next) {
    try {
      const userId = extractUserId(req);
      if (!userId) throw AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED');

      const result = await earnService.getStatus(userId);
      return res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async startSession(req, res, next) {
    try {
      const userId = extractUserId(req);
      if (!userId) throw AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED');

      const { method } = req.params;
      const parsed = startEarnSchema.safeParse(req.body || {});
      if (!parsed.success) {
        throw AppError.badRequest('Invalid payload', 'ERR_INVALID_PAYLOAD', parsed.error.flatten());
      }

      const result = await earnService.startSession(userId, method, parsed.data.targetUrl);

      await logUserActivity(req, 'earn.start', { method });
      await writeAudit(req, 'earn.start', 'earn_session', result.sessionId, { method });

      return res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async claimSession(req, res, next) {
    try {
      const userId = extractUserId(req);
      if (!userId) throw AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED');

      const { method } = req.params;
      const parsed = claimEarnSchema.safeParse(req.body);
      if (!parsed.success) {
        throw AppError.badRequest('Invalid payload', 'ERR_INVALID_PAYLOAD', parsed.error.flatten());
      }

      const result = await earnService.claimSession(userId, method, parsed.data);

      const metadata = {
        method,
        rewardCoins: result.rewardCoins,
        coinsBefore: result.coinsBefore,
        coinsAfter: result.coinsAfter,
      };
      await logUserActivity(req, 'earn.claim', metadata);
      await writeAudit(req, 'earn.claim', 'earn_session', result.sessionId, metadata);

      return res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async claimDiscordJoin(req, res, next) {
    try {
      const userId = extractUserId(req);
      if (!userId) throw AppError.unauthorized('Unauthorized', 'ERR_UNAUTHORIZED');

      const result = await earnService.claimDiscordJoin(userId, req.params.serverId);
      const metadata = {
        method: 'discord',
        resourceId: result.claimId,
        discordServerId: result.serverId,
        serverName: result.serverName,
        rewardCoins: result.rewardCoins,
        coinsBefore: result.coinsBefore,
        coinsAfter: result.coinsAfter,
        guildId: result.guildId,
        discordId: result.discordId,
      };
      await logUserActivity(req, 'earn.claim', metadata);
      await writeAudit(req, 'earn.claim', 'earn_reward_claim', result.claimId, metadata);

      return res.json(result);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new EarnController();
