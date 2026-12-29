const mongoose = require('mongoose');
const User = require('../../models/User');
const EarnRewardClaim = require('../../models/EarnRewardClaim');
const CoinTransaction = require('../../models/CoinTransaction');
const DiscordService = require('../../services/discord');
const { getSettings } = require('../../lib/settings');
const { acquireLock, releaseLock } = require('../../lib/redis');
const { invalidateUserCaches } = require('../../utils/userCacheInvalidation');
const { buildIdFilter, isValidEntityId } = require('../../utils/publicId');
const { roundCoins } = require('../billing/billing.pricing');
const AppError = require('../../utils/AppError');
const { getEarnConfig, isDiscordEarnConfigured } = require('./earn.config');
const { clearEarnStatusCaches } = require('./earn.claim.service');

const DISCORD_REWARD_TYPE = 'discord_join';

function buildDiscordClaimFilter(guildId, userObjectId, discordId) {
  const or = [];
  if (userObjectId) or.push({ userId: userObjectId });
  if (discordId) or.push({ externalAccountId: String(discordId) });
  return {
    rewardType: DISCORD_REWARD_TYPE,
    scopeKey: String(guildId),
    ...(or.length > 0 ? { $or: or } : { _id: null }),
  };
}

async function computeDiscordServersStatus(user, discordServers) {
  const servers = Array.isArray(discordServers) ? discordServers : [];
  if (servers.length === 0) return {};

  const discordProfile = user?.oauthProviders?.discord || {};
  const discordId = String(discordProfile.id || '').trim();
  const linked = DiscordService.isValidSnowflake(discordId);
  const guildIds = [...new Set(servers.map((s) => String(s.guildId || '').trim()).filter(Boolean))];

  const claimsByGuild = new Map();
  if (guildIds.length > 0 && (user?._id || linked)) {
    const or = [];
    if (user?._id) or.push({ userId: user._id });
    if (linked) or.push({ externalAccountId: discordId });
    const claims = await EarnRewardClaim.find({
      rewardType: DISCORD_REWARD_TYPE,
      scopeKey: { $in: guildIds },
      $or: or,
    })
      .select('scopeKey claimedAt rewardCoins')
      .lean();
    for (const c of claims) {
      if (!claimsByGuild.has(c.scopeKey)) claimsByGuild.set(c.scopeKey, c);
    }
  }

  const out = {};
  for (const srv of servers) {
    const configured = isDiscordEarnConfigured(srv);
    const guildId = String(srv.guildId || '').trim();
    const claim = guildId ? claimsByGuild.get(guildId) || null : null;

    let state = 'ready';
    if (claim) state = 'claimed';
    else if (!configured) state = 'unconfigured';
    else if (!linked) state = 'unlinked';

    out[srv.id] = {
      state,
      linked,
      discordUsername: linked ? (discordProfile.username || null) : null,
      claimed: Boolean(claim),
      claimedAt: claim?.claimedAt ? new Date(claim.claimedAt).toISOString() : null,
      rewardCoins: Number(srv.coins || 0),
      configured,
      oauthEnabled: Boolean(srv.oauthEnabled),
    };
  }
  return out;
}

function mapDiscordVerificationError(check) {
  if (check.code === 'ERR_EARN_DISCORD_RATE_LIMITED') {
    return AppError.tooManyRequests(check.error, check.code);
  }
  if (check.code === 'ERR_EARN_DISCORD_NOT_CONFIGURED' || check.code === 'ERR_EARN_DISCORD_INVALID_ID') {
    return AppError.badRequest(check.error, check.code);
  }
  return AppError.badGateway(check.error || 'Discord verification failed', check.code || 'ERR_EARN_DISCORD_API_ERROR');
}

async function claimDiscordJoinReward(userId, serverId) {
  const cleanUserId = String(userId || '').trim();
  const cleanServerId = String(serverId || '').trim();
  if (!isValidEntityId(cleanServerId, 'discordServer')) {
    throw AppError.badRequest('Invalid Discord server ID', 'ERR_EARN_DISCORD_SERVER_NOT_FOUND');
  }

  const user = await User.findOne(buildIdFilter(cleanUserId)).lean();
  if (!user) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

  const settings = await getSettings();
  const discordServers = getEarnConfig(settings).discordServers;
  const serverCfg = discordServers.find((s) => s.id === cleanServerId);
  if (!serverCfg) {
    throw AppError.notFound('Discord server reward not found', 'ERR_EARN_DISCORD_SERVER_NOT_FOUND');
  }
  if (!serverCfg.enabled) {
    throw AppError.badRequest('Discord join reward is currently disabled', 'ERR_EARN_METHOD_DISABLED');
  }
  if (!isDiscordEarnConfigured(serverCfg)) {
    throw AppError.badRequest('Discord join reward is not fully configured', 'ERR_EARN_DISCORD_NOT_CONFIGURED');
  }

  const lockKey = `earn:discord_claim:${user.publicId}:${serverCfg.guildId}`;
  const lockToken = await acquireLock(lockKey, 10000);
  if (!lockToken) {
    throw AppError.tooManyRequests('Reward claim already in progress', 'ERR_EARN_CLAIM_FAILED');
  }

  try {
    const discordId = String(user.oauthProviders?.discord?.id || '').trim();
    if (!DiscordService.isValidSnowflake(discordId)) {
      throw AppError.badRequest('Link your Discord account first to claim this reward', 'ERR_EARN_DISCORD_NOT_LINKED');
    }

    const guildId = serverCfg.guildId;
    const existingClaim = await EarnRewardClaim.findOne(
      buildDiscordClaimFilter(guildId, user._id, discordId)
    ).lean();
    if (existingClaim) {
      throw AppError.conflict('Discord join reward has already been claimed', 'ERR_EARN_DISCORD_ALREADY_CLAIMED');
    }

    const check = await DiscordService.isUserInServer(discordId, serverCfg.botToken, guildId);
    if (!check.ok) {
      throw mapDiscordVerificationError(check);
    }
    if (!check.inServer) {
      throw AppError.badRequest('Join the Discord server first to claim this reward', 'ERR_EARN_DISCORD_NOT_MEMBER');
    }

    const reward = Number(serverCfg.coins || 0);
    const now = new Date();
    const label = serverCfg.name ? `Discord server join (${serverCfg.name})` : 'Discord server join';
    let result = null;
    const txSession = await mongoose.connection.startSession();
    try {
      await txSession.withTransaction(async () => {
        const [claimDoc] = await EarnRewardClaim.create(
          [
            {
              userId: user._id,
              rewardType: DISCORD_REWARD_TYPE,
              scopeKey: guildId,
              externalAccountId: discordId,
              rewardCoins: reward,
              claimedAt: now,
              meta: {
                discordServerId: serverCfg.id,
                serverName: serverCfg.name || '',
                guildId,
                discordId,
                joinedAt: check.joinedAt || null,
              },
            },
          ],
          { session: txSession }
        );

        const updatedUser = await User.findOneAndUpdate(
          { _id: user._id },
          [{ $set: { coins: { $round: [{ $add: [{ $ifNull: ['$coins', 0] }, reward] }, 6] } } }],
          { returnDocument: 'after', updatePipeline: true, session: txSession }
        );
        if (!updatedUser) throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');

        if (reward > 0) {
          await CoinTransaction.create(
            [
              {
                userId: user._id,
                type: 'earn',
                amount: reward,
                balanceAfter: updatedUser.coins,
                description: `Earned via ${label}`,
                meta: {
                  method: 'discord',
                  discordServerId: serverCfg.id,
                  serverName: serverCfg.name || '',
                  guildId,
                  discordId,
                  claimId: claimDoc.publicId,
                },
              },
            ],
            { session: txSession }
          );
        }

        result = {
          ok: true,
          method: 'discord',
          serverId: serverCfg.id,
          serverName: serverCfg.name || '',
          claimId: claimDoc.publicId,
          rewardCoins: reward,
          coinsBefore: roundCoins(updatedUser.coins - reward),
          coinsAfter: roundCoins(updatedUser.coins),
          guildId,
          discordId,
        };
      });
    } catch (err) {
      if (err?.code === 11000) {
        throw AppError.conflict('Discord join reward has already been claimed', 'ERR_EARN_DISCORD_ALREADY_CLAIMED');
      }
      throw err;
    } finally {
      await txSession.endSession();
    }

    await Promise.all([clearEarnStatusCaches(user), invalidateUserCaches(user.publicId)]);
    return result;
  } finally {
    await releaseLock(lockKey, lockToken);
  }
}

module.exports = {
  DISCORD_REWARD_TYPE,
  computeDiscordServersStatus,
  claimDiscordJoinReward,
};
