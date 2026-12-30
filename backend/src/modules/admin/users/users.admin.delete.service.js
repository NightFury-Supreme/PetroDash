const User = require('../../../models/User');
const AppError = require('../../../utils/AppError');
const { withEntityLock } = require('../../../lib/entityLock');
const { sendMailTemplate } = require('../../../lib/mail');
const { writeAudit } = require('../../../middleware/audit');
const { extractAdminActor } = require('../../../utils/controllerHelpers');
const { isValidEntityId } = require('../../../utils/publicId');
const { deleteUserAccountAndData } = require('../../../services/userDeletionService');

const deleteUser = async (req, id) => {
  if (!isValidEntityId(String(id), 'user')) {
    throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
  }

  return withEntityLock(User, id, 'user:mutation', 15000, async (canonical) => {
    const user = await User.findById(canonical._id);
    if (!user) {
      throw AppError.notFound('User not found', 'ERR_USER_NOT_FOUND');
    }
    if (user.publicId === req.user?.sub) {
      throw AppError.forbidden('Cannot delete your own admin account', 'ERR_ADMIN_SELF_DELETE');
    }

    const email = user.email;
    const username = user.username;
    const summary = await deleteUserAccountAndData(user, {
      logPrefix: 'users.admin.delete',
      flushReason: 'user_deleted',
    });

    if (email) {
      await sendMailTemplate({
        to: email,
        templateKey: 'accountDeletedByAdmin',
        data: { username },
      }).catch((mailErr) => {
        process.stderr.write(`[users.admin.delete] deletion email failed for ${summary.publicUserId}: ${mailErr?.message || mailErr}\n`);
      });
    }

    const actor = extractAdminActor(req);
    await writeAudit(req, 'admin.user.delete', 'user', summary.publicUserId, {
      targetUserId: summary.publicUserId,
      serversDeleted: summary.serversDeleted,
      pendingServerDeletions: summary.pendingServerDeletions,
      pendingUserDeletion: summary.pendingUserDeletion,
      ...actor,
    });

    return {
      ok: true,
      success: true,
      code: 'SUCCESS_USER_DELETED',
      serversDeleted: summary.serversDeleted,
      totalServers: summary.totalServers,
      pendingCleanup: summary.pendingCleanup,
    };
  }, {
    notFoundMessage: 'User not found',
    notFoundCode: 'ERR_USER_NOT_FOUND',
    errorMessage: 'Operation in progress, please retry',
    errorCode: 'ERR_CONCURRENT_TRANSACTION',
    statusCode: 409,
  });
};

module.exports = { deleteUser };
