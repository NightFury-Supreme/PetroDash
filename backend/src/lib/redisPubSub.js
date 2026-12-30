const EventEmitter = require('events');
const { logRedisError } = require('./redisMemory');

const eventBus = new EventEmitter();
const channelEntries = new Map();
const pendingUnsubscribes = new Map();
let subscriberClient = null;

function isSubClosed(sub) {
  return !sub || sub.status === 'end' || sub.status === 'close';
}

function waitForSubscriberReady(sub, timeoutMs = 5000) {
  if (sub.status === 'ready') return Promise.resolve();
  if (isSubClosed(sub)) return Promise.reject(new Error('Redis subscriber closed'));
  return new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      clearTimeout(timer);
      sub.removeListener('ready', onReady);
      sub.removeListener('end', onEnd);
    };
    const onReady = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const onEnd = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Redis subscriber closed'));
    };
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Redis subscriber ready timeout'));
    }, timeoutMs);
    sub.once('ready', onReady);
    sub.once('end', onEnd);
  });
}

function getSubscriber(getClientFn) {
  if (subscriberClient) return subscriberClient;
  const base = getClientFn();
  if (!base) return null;
  subscriberClient = base.duplicate({ enableOfflineQueue: true });
  subscriberClient.on('error', (err) => logRedisError('subscriber', err));
  subscriberClient.on('ready', () => {
    const channels = [];
    for (const [channel, entry] of channelEntries.entries()) {
      if (entry.handlers.size > 0 && entry.subscribed) {
        channels.push(channel);
      }
    }
    if (channels.length > 0) {
      subscriberClient.subscribe(...channels).catch((err) => logRedisError('resubscribe', err));
    }
  });
  subscriberClient.on('message', (channel, message) => {
    const entry = channelEntries.get(channel);
    if (!entry) return;
    for (const fn of [...entry.handlers]) {
      try {
        fn(message);
      } catch (handlerErr) {
        logRedisError('subscriber.handler', handlerErr);
      }
    }
  });
  return subscriberClient;
}

function subscribeLocalEvent(channel, callback) {
  eventBus.on(channel, callback);
  let removed = false;
  return () => {
    if (removed) return;
    removed = true;
    eventBus.off(channel, callback);
  };
}

async function publishEvent(channel, message, { isConfigured, isReady, getClientFn }) {
  const payload = typeof message === 'string' ? message : JSON.stringify(message);
  if (!isConfigured()) {
    eventBus.emit(channel, payload);
    return;
  }
  if (!isReady()) {
    logRedisError('publish', new Error('Redis unavailable'));
    return;
  }
  try {
    await getClientFn().publish(channel, payload);
  } catch (err) {
    logRedisError('publish', err);
  }
}

async function safeUnsubscribeChannel(sub, channel) {
  if (isSubClosed(sub) || subscriberClient !== sub) return;
  const unsubPromise = (async () => {
    try {
      await sub.unsubscribe(channel);
    } catch (err) {
      logRedisError('unsubscribe', err);
    }
  })();
  const entry = { promise: unsubPromise };
  pendingUnsubscribes.set(channel, entry);
  try {
    await unsubPromise;
  } finally {
    if (pendingUnsubscribes.get(channel) === entry) {
      pendingUnsubscribes.delete(channel);
    }
  }
}

async function subscribeChannel(channel, callback, { isConfigured, getClientFn }) {
  if (!isConfigured()) return subscribeLocalEvent(channel, callback);
  const sub = getSubscriber(getClientFn);
  if (!sub) return subscribeLocalEvent(channel, callback);

  let entry = channelEntries.get(channel);
  if (!entry) {
    entry = {
      handlers: new Set(),
      subscribingPromise: null,
      subscribed: false,
      activeSub: sub,
    };
    channelEntries.set(channel, entry);
  }
  entry.handlers.add(callback);

  if (!entry.subscribed) {
    if (!entry.subscribingPromise) {
      const targetEntry = entry;
      targetEntry.subscribingPromise = (async () => {
        const pendingUnsub = pendingUnsubscribes.get(channel);
        if (pendingUnsub) await pendingUnsub.promise;
        if (channelEntries.get(channel) !== targetEntry || targetEntry.handlers.size === 0 || subscriberClient !== sub) {
          if (channelEntries.get(channel) === targetEntry) {
            channelEntries.delete(channel);
          }
          return;
        }
        await waitForSubscriberReady(sub);
        await sub.subscribe(channel);
        targetEntry.subscribingPromise = null;
        if (channelEntries.get(channel) !== targetEntry || targetEntry.handlers.size === 0 || subscriberClient !== sub) {
          if (channelEntries.get(channel) === targetEntry) {
            channelEntries.delete(channel);
          }
          await safeUnsubscribeChannel(sub, channel);
          return;
        }
        targetEntry.subscribed = true;
      })().catch((err) => {
        targetEntry.subscribingPromise = null;
        targetEntry.subscribed = false;
        if (channelEntries.get(channel) === targetEntry) {
          channelEntries.delete(channel);
        }
        throw err;
      });
    }

    try {
      await entry.subscribingPromise;
    } catch (err) {
      entry.handlers.delete(callback);
      if (entry.handlers.size === 0 && channelEntries.get(channel) === entry) {
        channelEntries.delete(channel);
      }
      logRedisError('subscribe', err);
      throw err;
    }
  }

  let removed = false;
  const boundEntry = entry;
  return async () => {
    if (removed) return;
    removed = true;
    boundEntry.handlers.delete(callback);
    if (boundEntry.handlers.size > 0) return;
    if (boundEntry.subscribingPromise) return;
    if (channelEntries.get(channel) !== boundEntry) return;
    boundEntry.subscribed = false;
    channelEntries.delete(channel);
    await safeUnsubscribeChannel(boundEntry.activeSub, channel);
  };
}

async function closeSubscriber() {
  if (!subscriberClient) return;
  const sub = subscriberClient;
  subscriberClient = null;
  channelEntries.clear();
  pendingUnsubscribes.clear();
  await sub.quit().catch((err) => logRedisError('subscriber.quit', err));
}

module.exports = {
  subscribeLocalEvent,
  publishEvent,
  subscribeChannel,
  closeSubscriber,
};
