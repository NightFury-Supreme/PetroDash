const PendingUpdate = require('../../models/PendingUpdate');
const { updatePanelUser } = require('../../services/pterodactyl');

async function syncPanelUser(user) {
  if (!user.pterodactylUserId) return;
  const payload = {
    email: user.email,
    username: user.username,
    first_name: user.firstName,
    last_name: user.lastName,
  };
  try {
    await updatePanelUser(user.pterodactylUserId, payload);
  } catch (syncErr) {
    process.stderr.write(`[profile.sync] panel user update failed for ${user.pterodactylUserId}: ${syncErr?.message || syncErr}\n`);
    await PendingUpdate.create({
      pterodactylUserId: user.pterodactylUserId,
      payload: JSON.stringify(payload),
    }).catch((err) => {
      process.stderr.write(`[profile.sync] pending update enqueue failed for ${user.pterodactylUserId}: ${err?.message || err}\n`);
    });
  }
}

module.exports = {
  syncPanelUser,
};
