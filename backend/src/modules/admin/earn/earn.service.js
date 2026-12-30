const { getSettings, clearSettingsCache } = require('../../../lib/settings');
const Settings = require('../../../models/Settings');
const EarnSession = require('../../../models/EarnSession');
const User = require('../../../models/User');
const DiscordService = require('../../../services/discord');
const AppError = require('../../../utils/AppError');
const { buildIdFilter, formatPublicEntity, generatePublicId, isValidEntityId } = require('../../../utils/publicId');
const { computeFieldDiffs, maskSensitiveDiffs } = require('../../../utils/safeFields');
const { deleteCache, deleteCachePattern } = require('../../../lib/redis');
const { DEFAULT_EARN_LINKVERTISE, DEFAULT_EARN_DISCORD } = require('../../../lib/economyDefaults');
const { decryptPathsOnObject } = require('../../../lib/crypto');
const { redactSecretFields, mergePreservingSecrets } = require('../../../lib/secretFields');
const { TOKEN_OR_HASH_RE } = require('../../earn/earn.linkvertise');
const {
  LEGACY_DISCORD_SERVER_ID,
  isValidLinkvertiseUrl,
  isValidDiscordInviteUrl,
  hasLegacyDiscordData,
} = require('../../earn/earn.config');

const LV_SECRET_FIELDS = ['antiBypassToken'];
const DISCORD_EARN_SECRET_FIELDS = ['botToken'];

function normalizeMethod(obj, def) {
  if (!obj) return def;
  return {
    enabled: !!obj.enabled,
    coins: Number(obj.coins ?? def.coins ?? 0),
    cooldownSeconds: Number(obj.cooldownSeconds ?? def.cooldownSeconds ?? 0),
    waitSeconds: Number(obj.waitSeconds ?? def.waitSeconds ?? 0),
    maxClaimsPerDay: Number(obj.maxClaimsPerDay ?? def.maxClaimsPerDay ?? 0),
    url: typeof obj.url === 'string' ? obj.url.trim() : (obj.url !== undefined ? obj.url : def.url),
    antiBypassToken: typeof obj.antiBypassToken === 'string'
      ? obj.antiBypassToken.trim()
      : (obj.antiBypassToken !== undefined ? obj.antiBypassToken : def.antiBypassToken),
  };
}

function normalizeDiscordServer(obj) {
  const src = obj || {};
  return {
    id: isValidEntityId(src.id, 'discordServer') ? src.id : generatePublicId('discordServer'),
    name: typeof src.name === 'string' ? src.name.trim().slice(0, 80) : '',
    enabled: Boolean(src.enabled),
    coins: Number(src.coins ?? DEFAULT_EARN_DISCORD.coins),
    inviteUrl: typeof src.inviteUrl === 'string' ? src.inviteUrl.trim() : DEFAULT_EARN_DISCORD.inviteUrl,
    iconUrl: DiscordService.isSafeGuildIconUrl(src.iconUrl) ? String(src.iconUrl).trim() : '',
    guildId: typeof src.guildId === 'string' ? src.guildId.trim() : DEFAULT_EARN_DISCORD.guildId,
    botToken: typeof src.botToken === 'string' ? src.botToken : DEFAULT_EARN_DISCORD.botToken,
  };
}

function getRawDiscordServers(earn) {
  if (Array.isArray(earn?.discordServers) && earn.discordServers.length > 0) {
    return earn.discordServers.map((s) => normalizeDiscordServer(s));
  }
  if (hasLegacyDiscordData(earn?.discord)) {
    return [normalizeDiscordServer({ ...earn.discord, id: LEGACY_DISCORD_SERVER_ID })];
  }
  return [];
}

function sanitizeEarn(e, redactSecrets = false, authDiscord = null) {
  const earn = e || {};
  const lv = normalizeMethod(earn.linkvertise, DEFAULT_EARN_LINKVERTISE);
  const servers = getRawDiscordServers(earn);
  const out = redactSecrets
    ? {
      linkvertise: redactSecretFields(lv, LV_SECRET_FIELDS),
      discordServers: servers.map((s) => redactSecretFields(s, DISCORD_EARN_SECRET_FIELDS)),
    }
    : {
      linkvertise: lv,
      discordServers: servers,
    };

  if (redactSecrets && authDiscord) {
    out.discordAuthFallback = {
      guildId: typeof authDiscord.guildId === 'string' ? authDiscord.guildId.trim() : '',
      hasBotToken: Boolean(String(authDiscord.botToken || '').trim()),
      oauthEnabled: Boolean(authDiscord.enabled && authDiscord.clientId && authDiscord.clientSecret),
    };
  }
  return out;
}

class EarnService {
  async getSettings() {
    const s = await getSettings();
    return sanitizeEarn(s?.earn, true, s?.auth?.discord);
  }

  async updateSettings(payload) {
    const current = await getSettings();
    const authDiscord = current?.auth?.discord || {};
    const originalEarn = sanitizeEarn(current?.earn, false);

    const updated = {
      linkvertise: normalizeMethod(current?.earn?.linkvertise, DEFAULT_EARN_LINKVERTISE),
      discordServers: getRawDiscordServers(current?.earn),
    };

    if (payload.linkvertise) {
      updated.linkvertise = mergePreservingSecrets(updated.linkvertise, payload.linkvertise, LV_SECRET_FIELDS);
      updated.linkvertise.url = typeof updated.linkvertise.url === 'string' ? updated.linkvertise.url.trim() : '';
      updated.linkvertise.antiBypassToken = typeof updated.linkvertise.antiBypassToken === 'string'
        ? updated.linkvertise.antiBypassToken.trim()
        : '';
    }

    if (updated.linkvertise.enabled) {
      if (!isValidLinkvertiseUrl(updated.linkvertise.url)) {
        throw AppError.badRequest('A valid Linkvertise URL is required', 'ERR_EARN_LV_URL_REQUIRED');
      }
      if (!TOKEN_OR_HASH_RE.test(String(updated.linkvertise.antiBypassToken || '').trim())) {
        throw AppError.badRequest('A valid 64-character Linkvertise Anti-Bypass token is required', 'ERR_EARN_LV_TOKEN_REQUIRED');
      }
    }

    let unsetLegacyDiscord = false;
    if (Array.isArray(payload.discordServers)) {
      const existingById = new Map(updated.discordServers.map((s) => [s.id, s]));
      const seenGuilds = new Set();
      const nextServers = [];

      for (const incoming of payload.discordServers) {
        const prev = incoming.id ? existingById.get(incoming.id) : null;
        const merged = normalizeDiscordServer(
          mergePreservingSecrets(prev || {}, incoming, DISCORD_EARN_SECRET_FIELDS)
        );
        const effectiveGuildId = merged.guildId || String(authDiscord.guildId || '').trim();
        const effectiveBotToken = merged.botToken || String(authDiscord.botToken || '').trim();

        if (merged.enabled) {
          if (!isValidDiscordInviteUrl(merged.inviteUrl)) {
            throw AppError.badRequest('A valid Discord invite URL is required', 'ERR_EARN_DISCORD_INVALID_INVITE');
          }
          if (!DiscordService.isValidSnowflake(effectiveGuildId)) {
            throw AppError.badRequest('A valid Discord server Guild ID is required', 'ERR_EARN_DISCORD_INVALID_ID');
          }
          if (!effectiveBotToken) {
            throw AppError.badRequest('A Discord bot token is required', 'ERR_EARN_DISCORD_NOT_CONFIGURED');
          }
        }
        const shouldFetchMeta = Boolean(
          merged.inviteUrl || (effectiveGuildId && effectiveBotToken)
        ) && (
          !prev
          || !merged.iconUrl
          || prev.inviteUrl !== merged.inviteUrl
          || prev.guildId !== merged.guildId
        );
        if (shouldFetchMeta) {
          const meta = await DiscordService.getServerMetadata({
            guildId: effectiveGuildId,
            botToken: effectiveBotToken,
            inviteUrl: merged.inviteUrl,
          });
          if (meta.iconUrl) merged.iconUrl = meta.iconUrl;
          if (!merged.name && meta.name) merged.name = meta.name;
        }
        if (effectiveGuildId && merged.enabled) {
          if (seenGuilds.has(effectiveGuildId)) {
            throw AppError.conflict('This Discord server is already configured', 'ERR_EARN_DISCORD_DUPLICATE_GUILD');
          }
          seenGuilds.add(effectiveGuildId);
        } else if (merged.guildId) {
          if (seenGuilds.has(merged.guildId)) {
            throw AppError.conflict('This Discord server is already configured', 'ERR_EARN_DISCORD_DUPLICATE_GUILD');
          }
          seenGuilds.add(merged.guildId);
        }
        nextServers.push(merged);
      }

      updated.discordServers = nextServers;
      unsetLegacyDiscord = true;
    }

    const updateOp = {
      $set: {
        earn: {
          linkvertise: updated.linkvertise,
          discordServers: updated.discordServers,
        },
      },
    };
    if (!unsetLegacyDiscord && current?.earn?.discord) {
      updateOp.$set.earn.discord = current.earn.discord;
    }

    const doc = await Settings.findOneAndUpdate({}, updateOp, { returnDocument: 'after', upsert: true });

    await clearSettingsCache();
    await Promise.allSettled([
      deleteCache('api:config'),
      deleteCachePattern('earn:status:*'),
    ]);

    const rawEarn = doc?.earn?.toObject ? doc.earn.toObject() : doc?.earn;
    const decryptedEarn = decryptPathsOnObject({ earn: rawEarn || {} }).earn;
    const newEarn = sanitizeEarn(decryptedEarn, false);
    const changes = maskSensitiveDiffs(computeFieldDiffs(newEarn, originalEarn, newEarn), ['token', 'secret']);

    return {
      updatedEarn: sanitizeEarn(decryptedEarn, true, authDiscord),
      changes,
    };
  }

  async patchSettings(payload) {
    return this.updateSettings(payload);
  }

  async getSessions({ userId, method, status }) {
    const q = {};
    if (userId) {
      const user = await User.findOne(buildIdFilter(userId)).select('_id').lean();
      if (!user) return [];
      q.userId = user._id;
    }
    if (method && ['linkvertise'].includes(String(method))) {
      q.method = { $eq: String(method) };
    }
    if (status && ['started', 'completed', 'expired'].includes(String(status))) {
      q.status = { $eq: String(status) };
    }

    const sessions = await EarnSession.find(q)
      .sort({ createdAt: -1 })
      .limit(500)
      .populate('userId', 'username email publicId')
      .lean();

    return sessions.map((s) => {
      const formatted = formatPublicEntity(s, 'earnSession');
      if (s.userId && typeof s.userId === 'object') {
        formatted.userId = formatPublicEntity(s.userId, 'user');
      }
      return formatted;
    });
  }
}

module.exports = new EarnService();
