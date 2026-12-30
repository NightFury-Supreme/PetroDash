const { DEFAULT_EARN_LINKVERTISE, DEFAULT_EARN_DISCORD } = require('../../lib/economyDefaults');
const DiscordService = require('../../services/discord');
const { isValidEntityId } = require('../../utils/publicId');
const { TOKEN_OR_HASH_RE } = require('./earn.linkvertise');

const LEGACY_DISCORD_SERVER_ID = 'dsc_00000000000000000001';

function startOfUtcDay(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  const i = Math.trunc(n);
  return Math.max(min, Math.min(max, i));
}

function isValidDiscordInviteUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return false;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase();
  if (host === 'discord.gg') {
    return /^\/[A-Za-z0-9-]{2,64}\/?$/.test(parsed.pathname);
  }
  if (host === 'discord.com' || host === 'www.discord.com' || host === 'discordapp.com') {
    return /^\/invite\/[A-Za-z0-9-]{2,64}\/?$/.test(parsed.pathname);
  }
  return false;
}

function isValidLinkvertiseUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return false;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  if (parsed.username || parsed.password || !parsed.hostname) return false;
  return true;
}

function isLinkvertiseEarnConfigured(lvCfg) {
  return Boolean(
    lvCfg
    && isValidLinkvertiseUrl(lvCfg.url)
    && TOKEN_OR_HASH_RE.test(String(lvCfg.antiBypassToken || '').trim())
  );
}

function isDiscordEarnConfigured(discordCfg) {
  return Boolean(
    discordCfg
    && isValidDiscordInviteUrl(discordCfg.inviteUrl)
    && DiscordService.isValidSnowflake(discordCfg.guildId)
    && String(discordCfg.botToken || '').trim()
  );
}

function hasLegacyDiscordData(legacy) {
  if (!legacy || typeof legacy !== 'object') return false;
  return Boolean(
    legacy.enabled
    || String(legacy.inviteUrl || '').trim()
    || String(legacy.guildId || '').trim()
    || String(legacy.botToken || '').trim()
  );
}

function normalizeDiscordServerEntry(raw, authDiscord, fallbackId = null) {
  const src = raw || {};
  const customGuildId = typeof src.guildId === 'string' ? src.guildId.trim() : '';
  const customBotToken = typeof src.botToken === 'string' ? src.botToken.trim() : '';
  const authGuildId = typeof authDiscord?.guildId === 'string' ? authDiscord.guildId.trim() : '';
  const authBotToken = typeof authDiscord?.botToken === 'string' ? authDiscord.botToken.trim() : '';
  const id = isValidEntityId(src.id, 'discordServer') ? src.id : (fallbackId || LEGACY_DISCORD_SERVER_ID);

  return {
    id,
    name: typeof src.name === 'string' ? src.name.trim().slice(0, 80) : '',
    enabled: Boolean(src.enabled),
    coins: clampInt(src.coins, 0, 1000000, DEFAULT_EARN_DISCORD.coins),
    inviteUrl: typeof src.inviteUrl === 'string' ? src.inviteUrl.trim() : DEFAULT_EARN_DISCORD.inviteUrl,
    iconUrl: DiscordService.isSafeGuildIconUrl(src.iconUrl) ? String(src.iconUrl).trim() : '',
    guildId: customGuildId || authGuildId,
    rawGuildId: customGuildId,
    botToken: customBotToken || authBotToken,
    rawBotToken: customBotToken,
    oauthEnabled: Boolean(authDiscord?.enabled && authDiscord?.clientId && authDiscord?.clientSecret),
  };
}

function getEarnConfig(settings) {
  const earn = settings?.earn || {};
  const authDiscord = settings?.auth?.discord || {};
  const normalizeLinkvertise = (m, defaults) => {
    const obj = m || {};
    return {
      enabled: Boolean(obj.enabled),
      coins: clampInt(obj.coins, 0, 1000000, defaults.coins),
      cooldownSeconds: clampInt(obj.cooldownSeconds, 0, 86400, defaults.cooldownSeconds),
      waitSeconds: clampInt(obj.waitSeconds, 0, 3600, defaults.waitSeconds),
      maxClaimsPerDay: clampInt(obj.maxClaimsPerDay, 0, 1000, defaults.maxClaimsPerDay),
      url: typeof obj.url === 'string' ? obj.url.trim() : defaults.url,
      antiBypassToken: typeof obj.antiBypassToken === 'string' ? obj.antiBypassToken.trim() : defaults.antiBypassToken,
    };
  };

  let rawServers = Array.isArray(earn.discordServers) ? earn.discordServers : [];
  if (rawServers.length === 0 && hasLegacyDiscordData(earn.discord)) {
    rawServers = [{ ...earn.discord, id: LEGACY_DISCORD_SERVER_ID }];
  }

  return {
    linkvertise: normalizeLinkvertise(earn.linkvertise, DEFAULT_EARN_LINKVERTISE),
    discordServers: rawServers.map((s) => normalizeDiscordServerEntry(s, authDiscord)),
  };
}

module.exports = {
  LEGACY_DISCORD_SERVER_ID,
  startOfUtcDay,
  clampInt,
  isValidLinkvertiseUrl,
  isLinkvertiseEarnConfigured,
  isValidDiscordInviteUrl,
  isDiscordEarnConfigured,
  hasLegacyDiscordData,
  getEarnConfig,
};
