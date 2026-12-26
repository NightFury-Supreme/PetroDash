const axios = require('axios');

const DISCORD_SNOWFLAKE_REGEX = /^[0-9]{17,20}$/;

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
}

module.exports = DiscordService;
