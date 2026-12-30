const mongoose = require('mongoose');

mongoose.plugin((schema) => {
    schema.set('versionKey', false);
});

let isConnected = false;
let connectionPromise = null;

async function migratePterodactylUserIndex() {
    const User = require('../models/User');
    await User.init();
    const indexes = await User.collection.indexes();
    const legacy = indexes.find(({ name, key, unique, sparse, partialFilterExpression }) =>
        name === 'pterodactylUserId_1' && key.pterodactylUserId === 1 &&
        Object.keys(key).length === 1 && unique && !sparse && !partialFilterExpression
    );
    if (!legacy) return;

    try {
        await User.collection.dropIndex(legacy.name);
    } catch (err) {
        if (err.codeName !== 'IndexNotFound') throw err;
    }
}

async function migrateSubscriptionIndexes() {
    const Subscription = require('../models/Subscription');
    await Subscription.init();
    const indexes = await Subscription.collection.indexes();
    const legacy = indexes.find(({ name, key, unique, sparse, partialFilterExpression }) =>
        name === 'paypalSubscriptionId_1' && key.paypalSubscriptionId === 1 &&
        Object.keys(key).length === 1 && unique && !sparse && !partialFilterExpression
    );
    if (!legacy) return;
    try {
        await Subscription.collection.dropIndex(legacy.name);
    } catch (err) {
        if (err.codeName !== 'IndexNotFound') throw err;
    }
}

async function migrateOAuthProviderIndexes() {
    const User = require('../models/User');
    await User.init();
    const indexes = await User.collection.indexes();
    for (const provider of ['discord', 'google']) {
        const keyPath = `oauthProviders.${provider}.id`;
        const legacy = indexes.find(({ name, key, unique, partialFilterExpression }) =>
            name === `${keyPath}_1` && key[keyPath] === 1 &&
            Object.keys(key).length === 1 && !unique && !partialFilterExpression
        );
        if (!legacy) continue;
        try {
            await User.collection.dropIndex(legacy.name);
        } catch (err) {
            if (err.codeName !== 'IndexNotFound') throw err;
        }
    }
}

async function dropIndexIfExists(collection, name) {
    try {
        await collection.dropIndex(name);
    } catch (err) {
        if (err.codeName !== 'IndexNotFound') throw err;
    }
}

async function migrateRedundantIndexes() {
    const Server = require('../models/Server');
    const AuditLog = require('../models/AuditLog');
    const CoinTransaction = require('../models/CoinTransaction');
    const TicketMessage = require('../models/TicketMessage');
    const User = require('../models/User');
    await Promise.all([Server.init(), AuditLog.init(), CoinTransaction.init(), TicketMessage.init(), User.init()]);
    const targets = [
        [Server.collection, 'owner_1'],
        [Server.collection, 'subuserEmails_1'],
        [AuditLog.collection, 'audience_1'],
        [CoinTransaction.collection, 'userId_1'],
        [CoinTransaction.collection, 'serverId_1'],
        [TicketMessage.collection, 'ticket_1'],
        [User.collection, 'referredBy_1'],
    ];
    for (const [collection, name] of targets) {
        const indexes = await collection.indexes();
        if (indexes.some((idx) => idx.name === name)) {
            await dropIndexIfExists(collection, name);
        }
    }
}

async function backfillTicketFirstAdminReply() {
    const Ticket = require('../models/Ticket');
    const TicketMessage = require('../models/TicketMessage');
    const needsBackfill = await Ticket.exists({ firstAdminReplyAt: null, lastAdminReplyAt: { $ne: null } });
    if (!needsBackfill) return;
    const rows = await TicketMessage.aggregate([
        { $match: { authorRole: { $in: ['admin', 'staff'] }, internal: { $ne: true } } },
        { $sort: { createdAt: 1 } },
        { $group: { _id: '$ticket', firstReplyAt: { $first: '$createdAt' } } },
    ]);
    if (rows.length === 0) return;
    const ops = rows.map((row) => ({
        updateOne: {
            filter: { _id: row._id, firstAdminReplyAt: null },
            update: { $set: { firstAdminReplyAt: row.firstReplyAt } },
        },
    }));
    await Ticket.bulkWrite(ops, { ordered: false });
}

async function connectToDatabase(retries = 5, delayMs = 1500) {
    if (isConnected && mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }
    if (connectionPromise) {
        return connectionPromise;
    }

    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) throw new Error('MONGODB_URI not set');

    const connectWithRetry = async (attempt = 1) => {
        try {
            return await mongoose.connect(mongoUri, {
                autoIndex: process.env.NODE_ENV !== 'production',
                serverSelectionTimeoutMS: 15000,
                socketTimeoutMS: 45000,
                maxPoolSize: 200,
                minPoolSize: 20,
                maxIdleTimeMS: 30000,
            });
        } catch (err) {
            if (attempt < retries) {
                const wait = delayMs * attempt;
                process.stderr.write(`[MongoDB] Connection attempt ${attempt}/${retries} failed (${err.message}). Retrying in ${wait}ms...\n`);
                await new Promise((resolve) => setTimeout(resolve, wait));
                return connectWithRetry(attempt + 1);
            }
            throw err;
        }
    };

    connectionPromise = connectWithRetry()
        .then(async (conn) => {
            await migratePterodactylUserIndex();
            await migrateOAuthProviderIndexes();
            await migrateSubscriptionIndexes();
            await migrateRedundantIndexes();
            await backfillTicketFirstAdminReply();
            isConnected = true;
            return conn;
        })
        .catch((err) => {
            isConnected = false;
            connectionPromise = null;
            throw err;
        });

    mongoose.connection.on('disconnected', () => {
        isConnected = false;
        connectionPromise = null;
    });

    return connectionPromise;
}

module.exports = { connectToDatabase };
