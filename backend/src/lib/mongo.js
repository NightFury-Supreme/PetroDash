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
                autoIndex: true,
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
