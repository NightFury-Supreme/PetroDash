const User = require('../../../models/User');
const { isValidEntityId } = require('../../../utils/publicId');
const AppError = require('../../../utils/AppError');
const { writeAudit } = require('../../../middleware/audit');
const avatarService = require('../../../services/avatarService');
const { withEntityLock } = require('../../../lib/entityLock');

function withUserLock(rawId, fn) {
  return withEntityLock(User, rawId, 'user:mutation', 5000, fn, {
    notFoundMessage: 'User not found',
    notFoundCode: 'ERR_USER_NOT_FOUND',
    errorMessage: 'Operation in progress, please retry',
    errorCode: 'ERR_CONCURRENT_TRANSACTION',
    statusCode: 409,
  });
}

async function uploadUserAvatar(req, id) {
  if (!isValidEntityId(String(id), 'user')) {
    throw new AppError('User not found', 404, 'ERR_USER_NOT_FOUND');
  }

  return withUserLock(id, async (canonical) => {
    const user = await User.findById(canonical._id);
    if (!user) {
      throw new AppError('User not found', 404, 'ERR_USER_NOT_FOUND');
    }

    if (!req.file || !req.file.buffer) {
      throw AppError.badRequest('No image file uploaded', 'ERR_UPLOAD_NO_FILE');
    }

    const oldPicture = user.profilePicture;
    const localPath = await avatarService.processAndSaveAvatar(req.file.buffer, user.publicId);
    user.profilePicture = localPath;
    await user.save();

    const publicUserId = user.publicId;
    const changes = { profilePicture: { old: oldPicture || null, new: localPath } };
    await writeAudit(req, 'admin.user.avatar_upload', 'user', publicUserId, {
      targetUserId: publicUserId,
      changes,
    });

    await avatarService.invalidateUserAvatarCaches(publicUserId);

    return { ok: true, code: 'USER_AVATAR_UPLOADED', profilePicture: localPath };
  });
}

async function resetUserAvatar(req, id) {
  if (!isValidEntityId(String(id), 'user')) {
    throw new AppError('User not found', 404, 'ERR_USER_NOT_FOUND');
  }

  return withUserLock(id, async (canonical) => {
    const user = await User.findById(canonical._id);
    if (!user) {
      throw new AppError('User not found', 404, 'ERR_USER_NOT_FOUND');
    }

    const oldPicture = user.profilePicture;
    const localPath = await avatarService.resetAvatarToGravatar(user);

    const publicUserId = user.publicId;
    const changes = { profilePicture: { old: oldPicture || null, new: localPath } };
    await writeAudit(req, 'admin.user.avatar_reset', 'user', publicUserId, {
      targetUserId: publicUserId,
      changes,
    });

    await avatarService.invalidateUserAvatarCaches(publicUserId);

    return { ok: true, code: 'USER_AVATAR_RESET', profilePicture: localPath };
  });
}

module.exports = {
  uploadUserAvatar,
  resetUserAvatar,
};
