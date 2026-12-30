const axios = require('axios');
const http = require('http');
const https = require('https');
const AppError = require('../utils/AppError');
const CircuitBreaker = require('../utils/circuitBreaker');
const TokenBucketLimiter = require('../utils/tokenBucketLimiter');

function parsePositiveNumberEnv(name, fallback, min = 0.01, max = 10000) {
  const raw = process.env[name];
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < min) return fallback;
  return Math.min(max, parsed);
}

const maxSockets = Math.floor(parsePositiveNumberEnv('PTERO_MAX_SOCKETS', 64, 1, 512));
const maxFreeSockets = Math.min(
  maxSockets,
  Math.floor(parsePositiveNumberEnv('PTERO_MAX_FREE_SOCKETS', 16, 1, 256))
);

const httpAgent = new http.Agent({
  keepAlive: true,
  family: 4,
  maxSockets,
  maxFreeSockets,
  timeout: 30000,
});
const httpsAgent = new https.Agent({
  keepAlive: true,
  family: 4,
  maxSockets,
  maxFreeSockets,
  timeout: 30000,
});

function getPanelBaseUrl() {
  return (process.env.PTERO_BASE_URL || '').trim().replace(/\/+$/, '');
}

function createPanelAxios(subPath, getApiKey, defaultTimeout = 10000) {
  const normalizedSubPath = subPath.startsWith('/') ? subPath : `/${subPath}`;
  const instance = axios.create({
    headers: {
      Accept: 'Application/vnd.pterodactyl.v1+json',
      'Content-Type': 'application/json',
    },
    timeout: defaultTimeout,
    httpAgent,
    httpsAgent,
  });

  instance.interceptors.request.use((config) => {
    const baseUrl = getPanelBaseUrl();
    const apiKey = typeof getApiKey === 'function' ? String(getApiKey() || '').trim() : '';
    if (baseUrl) {
      config.baseURL = `${baseUrl}${normalizedSubPath}`;
    }
    if (apiKey) {
      config.headers.Authorization = `Bearer ${apiKey}`;
    } else {
      delete config.headers.Authorization;
    }
    return config;
  });

  return instance;
}

async function withRetry(fn, { retries = 1, delayMs = 250, limiter = null } = {}) {
  let attempt = 0;
  let lastErr;
  while (attempt <= retries) {
    try {
      return await fn();
    } catch (e) {
      const status = e?.response?.status;
      const isNetwork = !status;
      const retryable = isNetwork || (status >= 500 && status < 600) || status === 429;
      if (!retryable || attempt === retries) {
        throw e;
      }
      if (status === 429 && (!limiter || !limiter.tryConsume(1))) {
        throw e;
      }
      const retryAfter = Number(e?.response?.headers?.['retry-after']);
      const baseWait = !Number.isNaN(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 2000)
        : delayMs * Math.pow(2, attempt);
      const jitter = Math.floor(Math.random() * Math.max(50, Math.floor(delayMs * 0.5)));
      const waitTime = Math.min(baseWait + jitter, 2500);
      await new Promise((resolve) => setTimeout(resolve, waitTime));
      attempt += 1;
      lastErr = e;
    }
  }
  throw lastErr;
}

function createPanelExecutor({
  failureThreshold = 5,
  resetTimeout = 30000,
  capacity = 180,
  refillRate = 3,
  maxQueueSize = 100,
  maxWaitMs = 5000,
  breaker: sharedBreaker = null,
} = {}) {
  const breaker = sharedBreaker || new CircuitBreaker({ failureThreshold, resetTimeout });
  const limiter = new TokenBucketLimiter({ capacity, refillRate, maxQueueSize, maxWaitMs });

  const execute = async function executePanelRequest(fn, options) {
    if (breaker.isBlocking()) {
      throw AppError.serviceUnavailable('External service is temporarily unavailable', 'ERR_PANEL_UNAVAILABLE');
    }
    await limiter.acquire(1);
    return breaker.execute(() => withRetry(fn, { ...(options || {}), limiter }));
  };
  execute.breaker = breaker;
  execute.limiter = limiter;
  return execute;
}

module.exports = {
  parsePositiveNumberEnv,
  getPanelBaseUrl,
  createPanelAxios,
  createPanelExecutor,
  httpAgent,
  httpsAgent,
};
