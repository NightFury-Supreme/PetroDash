const axios = require('axios');

const DISCORD_SNOWFLAKE_REGEX = /^[0-9]{17,20}$/;
const DISCORD_ICON_HASH_REGEX = /^(a_)?[a-f0-9]{16,64}$/i;
const DISCORD_INVITE_CODE_REGEX = /^[A-Za-z0-9-]{2,64}$/;

function extractInviteCode(inviteUrl) {
  try {
    const parsed = new URL(String(inviteUrl || '').trim());
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (host === 'discord.gg') {
      const code = parsed.pathname.replace(/^\/+|\/+$/g, '');
      return DISCORD_INVITE_CODE_REGEX.test(code) ? code : '';
    }
    if (host === 'discord.com' || host === 'www.discord.com' || host === 'discordapp.com') {
      const match = parsed.pathname.match(/^\/invite\/([A-Za-z0-9-]{2,64})\/?$/);
      return match ? match[1] : '';
    }
    return '';
  } catch {
    return '';
  }
}

function buildGuildIconUrl(guildId, iconHash) {
  const g = String(guildId || '').trim();
  const h = String(iconHash || '').trim();
  if (!DISCORD_SNOWFLAKE_REGEX.test(g) || !DISCORD_ICON_HASH_REGEX.test(h)) return '';
  return `https://cdn.discordapp.com/icons/${g}/${h}.png?size=128`;
}

function isSafeGuildIconUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'cdn.discordapp.com') return false;
    return /^\/icons\/[0-9]{17,20}\/(a_)?[a-f0-9]{16,64}\.png$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

class DiscordService {
  static async addUserToServer(userId, accessToken, botToken, guildId, roles = []) {
    const cleanGuildId = String(guildId || '').trim();
    const cleanUserId = String(userId || '').trim();
    if (!DISCORD_SNOWFLAKE_REGEX.test(cleanGuildId) || !DISCORD_SNOWFLAKE_REGEX.test(cleanUserId)) {
      return {
        success: false,
        error: 'Invalid Discord identifier format',
      };
    }

    try {
      const response = await axios.put(
        `https://discord.com/api/guilds/${encodeURIComponent(cleanGuildId)}/members/${encodeURIComponent(cleanUserId)}`,
        {
          access_token: accessToken,
          ...(roles.length > 0 && { roles }),
        },
        {
          timeout: 10000,
          headers: {
            Authorization: `Bot ${botToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      return { success: true, data: response.data };
    } catch (error) {
      if (error.response) {
        const { status, data } = error.response;

        if (status === 204) {
          return { success: true, message: 'User already in server' };
        }

        return {
          success: false,
          error: data.message || 'Discord API error',
          code: data.code,
          status,
        };
      }

      return {
        success: false,
        error: 'Network error connecting to Discord API',
      };
    }
  }

  static isValidSnowflake(value) {
    return DISCORD_SNOWFLAKE_REGEX.test(String(value || '').trim());
  }

  static async isUserInServer(userId, botToken, guildId) {
    const cleanGuildId = String(guildId || '').trim();
    const cleanUserId = String(userId || '').trim();
    const cleanBotToken = String(botToken || '').trim();
    if (!cleanBotToken) {
      return { ok: false, error: 'Discord bot token is not configured', code: 'ERR_EARN_DISCORD_NOT_CONFIGURED' };
    }
    if (!DISCORD_SNOWFLAKE_REGEX.test(cleanGuildId) || !DISCORD_SNOWFLAKE_REGEX.test(cleanUserId)) {
      return { ok: false, error: 'Invalid Discord identifier format', code: 'ERR_EARN_DISCORD_INVALID_ID' };
    }

    try {
      const response = await axios.get(
        `https://discord.com/api/v10/guilds/${encodeURIComponent(cleanGuildId)}/members/${encodeURIComponent(cleanUserId)}`,
        {
          timeout: 10000,
          headers: {
            Authorization: `Bot ${cleanBotToken}`,
          },
        }
      );
      return { ok: true, inServer: true, joinedAt: response.data?.joined_at || null };
    } catch (error) {
      if (error.response) {
        const { status, data } = error.response;
        if (status === 404) {
          if (data?.code === 10004) {
            return { ok: false, error: 'Discord server not found or bot is not a member', code: 'ERR_EARN_DISCORD_BOT_NOT_IN_GUILD' };
          }
          return { ok: true, inServer: false };
        }
        if (status === 429) {
          return { ok: false, error: 'Discord API rate limited, please try again shortly', code: 'ERR_EARN_DISCORD_RATE_LIMITED' };
        }
        if (status === 401 || status === 403) {
          return { ok: false, error: 'Discord bot cannot verify guild membership', code: 'ERR_EARN_DISCORD_BOT_ERROR' };
        }
        return { ok: false, error: data?.message || 'Discord API error', code: 'ERR_EARN_DISCORD_API_ERROR' };
      }
      return { ok: false, error: 'Network error connecting to Discord API', code: 'ERR_EARN_DISCORD_API_ERROR' };
    }
  }

  static isSafeGuildIconUrl(rawUrl) {
    return isSafeGuildIconUrl(rawUrl);
  }

  static async getServerMetadata({ guildId, botToken, inviteUrl }) {
    const cleanGuildId = String(guildId || '').trim();
    const cleanBotToken = String(botToken || '').trim();
    const inviteCode = extractInviteCode(inviteUrl);

    if (cleanBotToken && DISCORD_SNOWFLAKE_REGEX.test(cleanGuildId)) {
      try {
        const res = await axios.get(
          `https://discord.com/api/v10/guilds/${encodeURIComponent(cleanGuildId)}`,
          { timeout: 3500, headers: { Authorization: `Bot ${cleanBotToken}` } }
        );
        const iconUrl = buildGuildIconUrl(res.data?.id || cleanGuildId, res.data?.icon);
        const name = typeof res.data?.name === 'string' ? res.data.name.trim().slice(0, 80) : '';
        if (iconUrl || name) return { guildId: cleanGuildId, name, iconUrl };
      } catch (err) {
        process.stderr.write(`[Discord] guild metadata lookup failed (${cleanGuildId}): ${err.message}\n`);
      }
    }

    if (inviteCode) {
      try {
        const res = await axios.get(
          `https://discord.com/api/v10/invites/${encodeURIComponent(inviteCode)}`,
          { timeout: 3500 }
        );
        const guild = res.data?.guild || {};
        const resolvedGuildId = DISCORD_SNOWFLAKE_REGEX.test(String(guild.id || '')) ? String(guild.id) : cleanGuildId;
        const iconUrl = buildGuildIconUrl(resolvedGuildId, guild.icon);
        const name = typeof guild.name === 'string' ? guild.name.trim().slice(0, 80) : '';
        return { guildId: resolvedGuildId, name, iconUrl };
      } catch (err) {
        process.stderr.write(`[Discord] invite metadata lookup failed (${inviteCode}): ${err.message}\n`);
      }
    }

    return { guildId: cleanGuildId, name: '', iconUrl: '' };
  }
}

DiscordService.DISCORD_SNOWFLAKE_REGEX = DISCORD_SNOWFLAKE_REGEX;

module.exports = DiscordService;
