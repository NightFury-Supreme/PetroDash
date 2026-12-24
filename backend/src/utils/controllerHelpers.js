function extractUserId(req) {
  return (req?.user && (req.user.publicId || req.user.sub || req.user.userId || req.user.id)) || null;
}

function extractAdminActor(req) {
  return {
    adminId: extractUserId(req),
    adminUsername: req?.user?.username || 'admin',
    adminRole: req?.user?.role || 'admin',
  };
}

function setPrivateNoCache(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
}

function parsePagination(query = {}, defaultLimit = 25, maxLimit = 100) {
  const paginate = String(query.paginate || '').toLowerCase() === 'true';
  const page = Math.max(1, parseInt(String(query.page || '1'), 10) || 1);
  const rawLimit = query.pageSize ?? query.limit ?? defaultLimit;
  const pageSize = Math.max(1, Math.min(maxLimit, parseInt(String(rawLimit), 10) || defaultLimit));
  return {
    paginate,
    page,
    pageSize,
    skip: (page - 1) * pageSize,
  };
}

module.exports = {
  extractUserId,
  extractAdminActor,
  setPrivateNoCache,
  parsePagination,
};
