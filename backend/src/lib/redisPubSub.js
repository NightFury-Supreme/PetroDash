const EventEmitter = require('events');
const { logRedisError } = require('./redisMemory');

const eventBus = new EventEmitter();
const channelHandlers = new Map();
let subscriberClient = null;

function waitForSubscriberReady(sub, timeoutMs = 5000) {
  if (sub.status === 'ready') return Promise.resolve();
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
    const channels = [...channelHandlers.keys()];
    if (channels.length > 0) {
      subscriberClient.subscribe(...channels).catch((err) => logRedisError('resubscribe', err));
    }
  });
  subscriberClient.on('message', (channel, message) => {
    const handlers = channelHandlers.get(channel);
    if (!handlers) return;
    for (const fn of handlers) {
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
  return () => {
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

async function subscribeChannel(channel, callback, { isConfigured, getClientFn }) {
  if (!isConfigured()) return subscribeLocalEvent(channel, callback);
  const sub = getSubscriber(getClientFn);
  if (!sub) return subscribeLocalEvent(channel, callback);
  let handlers = channelHandlers.get(channel);
  const needSubscribe = !handlers;
  if (!handlers) {
    handlers = new Set();
    channelHandlers.set(channel, handlers);
  }
  handlers.add(callback);
  if (needSubscribe) {
    try {
      await waitForSubscriberReady(sub);
      await sub.subscribe(channel);
    } catch (err) {
      logRedisError('subscribe', err);
    }
  }
  return async () => {
    const set = channelHandlers.get(channel);
    if (!set) return;
    set.delete(callback);
    if (set.size === 0) {
      channelHandlers.delete(channel);
      try {
        await sub.unsubscribe(channel);
      } catch (err) {
        logRedisError('unsubscribe', err);
      }
    }
  };
}

async function closeSubscriber() {
  if (!subscriberClient) return;
  const sub = subscriberClient;
  subscriberClient = null;
  channelHandlers.clear();
  await sub.quit().catch((err) => logRedisError('subscriber.quit', err));
}

module.exports = {
  subscribeLocalEvent,
  publishEvent,
  subscribeChannel,
  closeSubscriber,
};
