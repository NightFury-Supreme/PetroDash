const AppError = require('../utils/AppError');

const ROLES = Object.freeze(['user', 'staff', 'admin']);
const STAFF_ROLES = Object.freeze(['staff', 'admin']);

function isAdminRole(role) {
  return role === 'admin';
}

function isStaffRole(role) {
  return role === 'staff';
}

function isStaffOrAdmin(role) {
  return role === 'staff' || role === 'admin';
}

function assertStaffCanManageTarget(req, targetUser) {
  if (isAdminRole(req?.user?.role)) return;
  if (!isStaffRole(req?.user?.role)) {
    throw AppError.forbidden('Forbidden', 'ERR_FORBIDDEN');
  }
  if (!targetUser || targetUser.role !== 'user') {
    throw AppError.forbidden(
      'Staff members can only perform this action on standard user accounts.',
      'ERR_STAFF_FORBIDDEN_TARGET'
    );
  }
}

module.exports = {
  ROLES,
  STAFF_ROLES,
  isAdminRole,
  isStaffRole,
  isStaffOrAdmin,
  assertStaffCanManageTarget,
};
