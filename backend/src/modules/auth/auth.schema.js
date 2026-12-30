const { z } = require('zod');

const strongPassword = z.string().min(12).max(200).regex(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).+$/);

const loginSchema = z.object({
  emailOrUsername: z.string().trim().min(1),
  password: z.string().min(1),
});

const login2faSchema = z.object({
  tempToken: z.string().min(1),
  code: z.string().trim().min(6).max(8),
});

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  username: z.string().trim().min(3, 'ERR_USERNAME_MIN').max(30, 'ERR_USERNAME_MAX').regex(/^[a-zA-Z0-9_-]+$/, 'ERR_USERNAME_FORMAT'),
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  password: strongPassword,
  ref: z.string().trim().max(32).optional(),
});

const forgotSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

const resetSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  code: z.string().trim().length(8),
  newPassword: strongPassword,
});

const verifyCodeSchema = z.object({
  email: z.string().trim().toLowerCase().email().optional(),
  code: z.string().trim().length(8),
});

const oauthExchangeSchema = z.object({
  code: z.string().trim().min(16).max(256),
});

module.exports = {
  strongPassword,
  loginSchema,
  login2faSchema,
  registerSchema,
  forgotSchema,
  resetSchema,
  verifyCodeSchema,
  oauthExchangeSchema,
};
