const User = require('../../../models/User');
const AppError = require('../../../utils/AppError');
const { escapeRegex } = require('../../../utils/safeFields');

const PUBLIC_USER_ID_REGEX = /^usr_[a-zA-Z0-9]+$/;

function maskEmail(email) {
  const str = String(email || '');
  const atIndex = str.indexOf('@');
  if (atIndex <= 0) return str;
  const local = str.slice(0, atIndex);
  const domain = str.slice(atIndex + 1);
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

function pickAvatar(user) {
  return (
    user?.profilePicture ||
    user?.oauthProviders?.discord?.avatar ||
    user?.oauthProviders?.google?.picture ||
    ''
  );
}

function formatCandidateEmail(email, isAdmin) {
  if (isAdmin) {
    return email;
  }
  return maskEmail(email);
}

async function searchSubuserCandidates({ server, isAdmin, query }) {
  const q = String(query || '').trim();
  if (isAdmin ? q.length < 2 : q.length < 3) return [];

  const ownerPublicId = server?.owner?.publicId || null;
  let filter;
  if (PUBLIC_USER_ID_REGEX.test(q)) {
    filter = { publicId: q };
  } else if (isAdmin) {
    const regex = new RegExp(escapeRegex(q), 'i');
    filter = { $or: [{ username: regex }, { email: regex }] };
  } else {
    if (q.includes('@')) return [];
    filter = { username: new RegExp(`^${escapeRegex(q)}$`, 'i') };
  }

  const docs = await User.find(filter)
    .select('publicId username email profilePicture oauthProviders.discord.avatar oauthProviders.google.picture')
    .limit(8)
    .lean();

  return docs.map((u) => ({
    identifier: u.publicId,
    username: u.username,
    email: formatCandidateEmail(u.email, isAdmin),
    avatar: pickAvatar(u),
    isOwner: Boolean(ownerPublicId && u.publicId === ownerPublicId),
    source: 'dashboard',
  }));
}

async function resolveSubuserTarget(rawInput, server, { isAdmin = false } = {}) {
  const input = String(rawInput || '').trim();
  if (!input) {
    throw AppError.badRequest('User identifier is required', 'ERR_INVALID_PAYLOAD');
  }

  let filter;
  if (PUBLIC_USER_ID_REGEX.test(input)) {
    filter = { publicId: input };
  } else if (input.includes('@')) {
    filter = { email: new RegExp(`^${escapeRegex(input)}$`, 'i') };
  } else {
    filter = { username: new RegExp(`^${escapeRegex(input)}$`, 'i') };
  }

  const doc = await User.findOne(filter).select('publicId username email').lean();
  const isOwner = Boolean(doc && server?.owner?.publicId && doc.publicId === server.owner.publicId);
  if (!doc || (!isAdmin && isOwner)) {
    throw AppError.badRequest('User cannot be invited as a subuser', 'ERR_SUBUSER_TARGET_INVALID');
  }

  if (isOwner) {
    throw AppError.badRequest('Cannot invite server owner as a subuser', 'ERR_CANNOT_INVITE_OWNER');
  }

  return { email: doc.email, username: doc.username, publicId: doc.publicId };
}

module.exports = {
  searchSubuserCandidates,
  resolveSubuserTarget,
};
