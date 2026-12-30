db = db.getSiblingDB('pterodash');

const collections = [
  'auditlogs',
  'coinpacks',
  'cointransactions',
  'coupons',
  'defaultresources',
  'earnrewardclaims',
  'earnsessions',
  'eggs',
  'eggcategories',
  'emails',
  'gifts',
  'giftredemptions',
  'locations',
  'payments',
  'pendingdeletions',
  'pendingupdates',
  'plans',
  'plancategories',
  'servers',
  'settings',
  'shopitems',
  'subscriptions',
  'tickets',
  'ticketmessages',
  'uptimelogs',
  'users',
  'userplans',
  'usersessions',
  'verificationtokens',
  'webhookevents',
];

const existing = new Set(db.getCollectionNames());
for (const name of collections) {
  if (!existing.has(name)) {
    db.createCollection(name);
  }
}

db.users.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.users.createIndex({ email: 1 }, { unique: true });
db.users.createIndex({ username: 1 }, { unique: true });
db.users.createIndex({ referralCode: 1 }, { unique: true, sparse: true });
db.users.createIndex(
  { pterodactylUserId: 1 },
  {
    name: 'uniq_linked_pterodactyl_user',
    unique: true,
    partialFilterExpression: { pterodactylUserId: { $type: 'number' } },
  }
);
db.users.createIndex({ referredBy: 1, createdAt: -1 });
db.users.createIndex(
  { 'oauthProviders.discord.id': 1 },
  {
    name: 'uniq_oauth_discord_id',
    unique: true,
    partialFilterExpression: { 'oauthProviders.discord.id': { $type: 'string' } },
  }
);
db.users.createIndex(
  { 'oauthProviders.google.id': 1 },
  {
    name: 'uniq_oauth_google_id',
    unique: true,
    partialFilterExpression: { 'oauthProviders.google.id': { $type: 'string' } },
  }
);

db.servers.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.servers.createIndex({ owner: 1, createdAt: -1 });
db.servers.createIndex({ owner: 1, status: 1 });
db.servers.createIndex({ locationId: 1 });
db.servers.createIndex({ eggId: 1 });
db.servers.createIndex({ status: 1, locationId: 1 });
db.servers.createIndex({ status: 1, eggId: 1 });
db.servers.createIndex({ status: 1, priority: -1, createdAt: 1 });
db.servers.createIndex({ status: 1, createdAt: -1 });
db.servers.createIndex({ status: 1, suspendedUntil: 1 });
db.servers.createIndex({ status: 1, suspendedAt: 1 });
db.servers.createIndex({ createdAt: -1 });
db.servers.createIndex({ panelServerId: 1 });
db.servers.createIndex({ panelServerId: 1, status: 1 });
db.servers.createIndex({ identifier: 1 }, { sparse: true });
db.servers.createIndex({ subuserEmails: 1, createdAt: -1 });
db.servers.createIndex({ 'billing.mode': 1, status: 1 });
db.servers.createIndex({ 'renewal.expiresAt': 1, status: 1 });

db.userplans.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.userplans.createIndex({ userId: 1, status: 1 });
db.userplans.createIndex({ planId: 1, status: 1 });
db.userplans.createIndex({ expiresAt: 1, status: 1 });
db.userplans.createIndex({ status: 1, createdAt: -1 });
db.userplans.createIndex({ createdAt: -1 });

db.auditlogs.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.auditlogs.createIndex({ createdAt: -1 });
db.auditlogs.createIndex({ action: 1, createdAt: -1 });
db.auditlogs.createIndex({ actorId: 1, createdAt: -1 });
db.auditlogs.createIndex({ targetUserId: 1, createdAt: -1 });
db.auditlogs.createIndex({ resourceType: 1, resourceId: 1, createdAt: -1 });
db.auditlogs.createIndex({ audience: 1, createdAt: -1 });
db.auditlogs.createIndex({ audience: 1, targetUserId: 1, createdAt: -1 });
db.auditlogs.createIndex({ audience: 1, actorId: 1, createdAt: -1 });
db.auditlogs.createIndex({ audience: 1, resourceType: 1, resourceId: 1, createdAt: -1 });
db.auditlogs.createIndex({ severity: 1, createdAt: -1 });
db.auditlogs.createIndex({ requestId: 1 });

db.cointransactions.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.cointransactions.createIndex({ userId: 1, createdAt: -1 });
db.cointransactions.createIndex({ serverId: 1, createdAt: -1 });
db.cointransactions.createIndex({ userId: 1, serverId: 1, type: 1, 'meta.hourBucket': 1 });
db.cointransactions.createIndex(
  { userId: 1, serverId: 1, type: 1, 'meta.hourBucket': 1 },
  {
    name: 'uniq_hourly_charge_rollup_bucket',
    unique: true,
    partialFilterExpression: {
      type: 'server_hourly_charge',
      'meta.isRollup': true,
      'meta.hourBucket': { $type: 'string' },
    },
  }
);

db.coupons.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.coupons.createIndex({ code: 1 }, { unique: true });

db.earnrewardclaims.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.earnrewardclaims.createIndex({ userId: 1 });
db.earnrewardclaims.createIndex({ rewardType: 1 });
db.earnrewardclaims.createIndex({ claimedAt: 1 });
db.earnrewardclaims.createIndex(
  { rewardType: 1, scopeKey: 1, userId: 1 },
  { unique: true, name: 'uniq_reward_claim_user' }
);
db.earnrewardclaims.createIndex(
  { rewardType: 1, scopeKey: 1, externalAccountId: 1 },
  { unique: true, name: 'uniq_reward_claim_external' }
);

db.earnsessions.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.earnsessions.createIndex({ userId: 1, createdAt: -1 });
db.earnsessions.createIndex({ userId: 1, method: 1, createdAt: -1 });
db.earnsessions.createIndex({ status: 1, creditedAt: 1, createdAt: -1 });
db.earnsessions.createIndex({ method: 1, status: 1, createdAt: -1 });
db.earnsessions.createIndex(
  { provider: 1, providerTxId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      provider: { $type: 'string' },
      providerTxId: { $type: 'string' },
    },
  }
);
db.earnsessions.createIndex({ createdAt: -1 });

db.eggs.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.eggcategories.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.eggcategories.createIndex({ name: 1 }, { unique: true });

db.gifts.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.gifts.createIndex({ code: 1 }, { unique: true });
db.gifts.createIndex({ createdBy: 1, createdAt: -1 });
db.gifts.createIndex({ createdBy: 1, source: 1, enabled: 1 });
db.gifts.createIndex({ validFrom: 1, validUntil: 1, enabled: 1 });
db.gifts.createIndex({ createdAt: -1 });

db.giftredemptions.createIndex({ gift: 1, user: 1 }, { unique: true });
db.giftredemptions.createIndex({ gift: 1, redeemedAt: -1 });
db.giftredemptions.createIndex({ user: 1, redeemedAt: -1 });

db.locations.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.locations.createIndex({ createdAt: -1 });

db.payments.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.payments.createIndex({ providerOrderId: 1 }, { unique: true });
db.payments.createIndex({ userId: 1, status: 1 });
db.payments.createIndex({ userId: 1, createdAt: -1 });
db.payments.createIndex({ status: 1, createdAt: -1 });
db.payments.createIndex({ createdAt: -1 });

db.pendingdeletions.createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

db.plans.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.plans.createIndex({ visibility: 1, enabled: 1, popular: -1, sortOrder: 1, createdAt: -1 });
db.plans.createIndex({ category: 1 });

db.plancategories.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.plancategories.createIndex({ name: 1 }, { unique: true });

db.shopitems.createIndex({ key: 1 }, { unique: true });
db.shopitems.createIndex({ enabled: 1, key: 1 });

db.subscriptions.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.subscriptions.createIndex({ provider: 1, providerSubscriptionId: 1 }, { unique: true });
db.subscriptions.createIndex(
  { paypalSubscriptionId: 1 },
  {
    name: 'uniq_legacy_paypal_subscription',
    unique: true,
    partialFilterExpression: { paypalSubscriptionId: { $type: 'string' } },
  }
);
db.subscriptions.createIndex({ userId: 1, status: 1 });
db.subscriptions.createIndex({ status: 1, currentPeriodEnd: 1 });
db.subscriptions.createIndex({ createdAt: -1 });

db.tickets.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.tickets.createIndex({ user: 1, status: 1, createdAt: -1 });
db.tickets.createIndex({ user: 1, deletedByUser: 1, updatedAt: -1 });
db.tickets.createIndex({ user: 1, deletedByUser: 1, createdAt: -1 });
db.tickets.createIndex({ status: 1, priority: 1, updatedAt: -1 });
db.tickets.createIndex({ lastUserActivityAt: -1 });
db.tickets.createIndex({ lastAdminReplyAt: -1 });
db.tickets.createIndex(
  { firstAdminReplyAt: 1 },
  { partialFilterExpression: { firstAdminReplyAt: { $type: 'date' } } }
);
db.tickets.createIndex({ deletedByUser: 1, status: 1, updatedAt: -1 });
db.tickets.createIndex({ deletedByUser: 1, updatedAt: -1 });
db.tickets.createIndex({ deletedByUser: 1, createdAt: -1 });
db.tickets.createIndex({ deletedByUser: 1, priority: -1, updatedAt: -1 });
db.tickets.createIndex({ category: 1, status: 1, deletedByUser: 1 });
db.tickets.createIndex({ title: 'text', tags: 'text' });
db.tickets.createIndex({ user: 1, deletedByUser: 1, status: 1, updatedAt: -1 });
db.tickets.createIndex({ user: 1, deletedByUser: 1, category: 1, updatedAt: -1 });
db.tickets.createIndex({ status: 1, createdAt: -1 });

db.ticketmessages.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.ticketmessages.createIndex({ ticket: 1, _id: -1 });
db.ticketmessages.createIndex({ ticket: 1, createdAt: 1 });
db.ticketmessages.createIndex({ ticket: 1, internal: 1, createdAt: 1 });
db.ticketmessages.createIndex({ ticket: 1, author: 1, _id: -1 });
db.ticketmessages.createIndex({ authorRole: 1, createdAt: 1 });

db.uptimelogs.createIndex({ nodeId: 1, date: 1 }, { unique: true });
db.uptimelogs.createIndex({ date: -1, nodeId: 1 });

db.usersessions.createIndex({ publicId: 1 }, { unique: true, sparse: true });
db.usersessions.createIndex({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });
db.usersessions.createIndex({ userId: 1, lastActive: -1 });

db.verificationtokens.createIndex({ userId: 1 });
db.verificationtokens.createIndex({ tokenHash: 1 }, { unique: true });
db.verificationtokens.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
db.verificationtokens.createIndex({ userId: 1, purpose: 1, usedAt: 1 });

db.webhookevents.createIndex({ provider: 1, eventId: 1 }, { unique: true });
db.webhookevents.createIndex({ receivedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

if (db.settings.countDocuments({}) === 0) {
  db.settings.insertOne({
    siteName: 'PteroDash',
    siteIcon: '',
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

print('PetroDash database initialized successfully.');
