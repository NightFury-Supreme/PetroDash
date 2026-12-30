const { z } = require('zod');
const { strictBoolean } = require('../../../lib/zodHelpers');
const { isValidEntityId } = require('../../../utils/publicId');
const DiscordService = require('../../../services/discord');
const { isValidLinkvertiseUrl, isValidDiscordInviteUrl } = require('../../earn/earn.config');

const discordServerSchema = z.object({
  id: z.string().refine((val) => isValidEntityId(val, 'discordServer'), { message: 'ERR_EARN_DISCORD_SERVER_NOT_FOUND' }).optional(),
  name: z.string().max(80).optional().or(z.literal('')),
  enabled: strictBoolean.optional(),
  coins: z.coerce.number().int().min(0).max(1000000).optional(),
  inviteUrl: z
    .string()
    .max(512)
    .refine((val) => !val || isValidDiscordInviteUrl(val), { message: 'ERR_EARN_DISCORD_INVALID_INVITE' })
    .optional()
    .or(z.literal('')),
  guildId: z
    .string()
    .max(32)
    .refine((val) => !val || DiscordService.isValidSnowflake(val), { message: 'ERR_EARN_DISCORD_INVALID_ID' })
    .optional()
    .or(z.literal('')),
  botToken: z.string().max(2048).optional().or(z.literal('')),
});

const earnPatchSchema = z.object({
  linkvertise: z.object({
    enabled: strictBoolean.optional(),
    coins: z.coerce.number().int().min(0).max(1000000).optional(),
    cooldownSeconds: z.coerce.number().int().min(0).max(86400).optional(),
    waitSeconds: z.coerce.number().int().min(0).max(3600).optional(),
    maxClaimsPerDay: z.coerce.number().int().min(0).max(1000).optional(),
    url: z
      .string()
      .trim()
      .max(2048)
      .refine((val) => !val || isValidLinkvertiseUrl(val), { message: 'ERR_EARN_LV_URL_REQUIRED' })
      .optional()
      .or(z.literal('')),
    antiBypassToken: z.string().trim().regex(/^(?:|[A-Za-z0-9]{64})$/, 'ERR_EARN_LV_TOKEN_REQUIRED').optional().or(z.literal('')),
  }).optional(),
  discordServers: z.array(discordServerSchema).max(25).optional(),
});

const getSessionsQuerySchema = z.object({
  userId: z.string().refine((val) => isValidEntityId(val, 'user'), { message: 'Invalid user ID' }).optional(),
  method: z.enum(['linkvertise']).optional(),
  status: z.enum(['started', 'completed', 'expired']).optional(),
});

module.exports = {
  earnPatchSchema,
  getSessionsQuerySchema,
};
