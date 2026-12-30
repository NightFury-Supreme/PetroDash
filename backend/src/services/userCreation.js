const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const DefaultResources = require('../models/DefaultResources');
const { getSettings } = require('../lib/settings');
const { writeAudit } = require('../middleware/audit');
const { checkUserExists, findPanelUser } = require('./pterodactyl');
const { isHourlyMode, roundCoins } = require('../modules/billing/billing.pricing');
const AppError = require('../utils/AppError');
const { setReferrer, grantReferralRewards, createPterodactylUser } = require('./userCreation.helpers');

class UserCreationService {
  static async createUser(userData) {
    const { email, username, firstName, lastName, password, ref, oauthProviders } = userData;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : email;

    const existingEmail = await User.findOne({ email: { $eq: normalizedEmail } }).select('_id').lean();
    const existingUsername = existingEmail
      ? null
      : await User.findOne({ username: { $eq: username } })
        .collation({ locale: 'en', strength: 2 })
        .select('_id')
        .lean();
    if (existingEmail || existingUsername) {
      throw AppError.conflict('Email or username already in use', 'ERR_USER_EXISTS');
    }

    const existingPanelUser = await findPanelUser(normalizedEmail).catch((err) => {
      process.stderr.write(`[UserCreation] findPanelUser check failed: ${err?.message || err}\n`);
      return null;
    });
    if (!existingPanelUser) {
      const pteroCheck = await checkUserExists(null, username).catch((err) => {
        process.stderr.write(`[UserCreation] checkUserExists check failed: ${err?.message || err}\n`);
        return { usernameExists: false };
      });
      if (pteroCheck?.usernameExists) {
        throw AppError.conflict('Username already exists in Pterodactyl panel', 'ERR_USERNAME_IN_USE');
      }
    }

    const [defaults, settings] = await Promise.all([
      DefaultResources.findOne({}).lean(),
      getSettings(),
    ]);
    const hourly = isHourlyMode(settings);
    const passwordHash = password ? await bcrypt.hash(password, 12) : undefined;

    let referralCode = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const base = username.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
      const candidate = `${base}${suffix}`.slice(0, 12);
      const taken = await User.exists({ referralCode: candidate });
      if (!taken) {
        referralCode = candidate;
        break;
      }
    }

    const resources = hourly
      ? { diskMb: 0, memoryMb: 0, cpuPercent: 0, backups: 0, databases: 0, allocations: 0, serverSlots: 0 }
      : {
          diskMb: Number(defaults?.diskMb ?? 5120),
          memoryMb: Number(defaults?.memoryMb ?? 2048),
          cpuPercent: Number(defaults?.cpuPercent ?? 80),
          backups: Number(defaults?.backups ?? 0),
          databases: Number(defaults?.databases ?? 0),
          allocations: Number(defaults?.allocations ?? 1),
          serverSlots: Number(defaults?.serverSlots ?? 1),
        };

    const user = await User.create({
      email: normalizedEmail,
      username,
      firstName,
      lastName,
      passwordHash,
      oauthProviders: oauthProviders || {},
      referralCode,
      coins: roundCoins(Number(defaults?.coins || 0)),
      resources,
    });

    try {
      await this.setReferrer(user, ref);
      try {
        await this.createPterodactylUser(user, password);
      } catch (pteroErr) {
        await writeAudit(user.publicId, 'pterodactyl.user.sync_deferred', 'user', user.publicId, {
          error: pteroErr.message,
          stage: 'register',
        }).catch((auditErr) => {
          process.stderr.write(`[UserCreation] Sync deferred audit failed: ${auditErr?.message || auditErr}\n`);
        });
      }
      return user;
    } catch (err) {
      await User.deleteOne({ _id: user._id }).catch((delErr) => {
        process.stderr.write(`[UserCreation] Rollback delete failed for ${user.publicId}: ${delErr?.message || delErr}\n`);
      });
      throw err;
    }
  }

  static async linkOAuthProvider(user, oauthData) {
    const { provider, data } = oauthData;
    user.oauthProviders = user.oauthProviders || {};
    user.oauthProviders[provider] = data;
    await user.save();
    if (!user.pterodactylUserId) {
      try {
        await this.createPterodactylUser(user);
      } catch (pteroErr) {
        await writeAudit(user.publicId, 'pterodactyl.user.sync_deferred', 'user', user.publicId, {
          error: pteroErr.message,
          stage: 'oauth',
        }).catch((auditErr) => {
          process.stderr.write(`[UserCreation] OAuth sync deferred audit failed: ${auditErr?.message || auditErr}\n`);
        });
      }
    }
  }

  static setReferrer(user, ref) {
    return setReferrer(user, ref);
  }

  static grantReferralRewards(user) {
    return grantReferralRewards(user);
  }

  static createPterodactylUser(user, password) {
    return createPterodactylUser(user, password);
  }

  static formatUserResponse(user) {
    return {
      id: user.publicId,
      email: user.email,
      username: user.username,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      coins: roundCoins(Number(user.coins || 0)),
      pterodactylUserId: user.pterodactylUserId || null,
      resources: user.resources,
      emailVerified: Boolean(user.emailVerified),
    };
  }
}

module.exports = UserCreationService;
