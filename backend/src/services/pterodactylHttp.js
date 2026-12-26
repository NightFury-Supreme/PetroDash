const axios = require('axios');
const http = require('http');
const https = require('https');
const CircuitBreaker = require('../utils/circuitBreaker');
const TokenBucketLimiter = require('../utils/tokenBucketLimiter');

const httpAgent = new http.Agent({ keepAlive: true, family: 4 });
const httpsAgent = new https.Agent({ keepAlive: true, family: 4 });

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

async function withRetry(fn, { retries = 1, delayMs = 250 } = {}) {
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
      const retryAfter = Number(e?.response?.headers?.['retry-after']);
      const waitTime = !Number.isNaN(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 2000)
        : delayMs * Math.pow(2, attempt);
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
} = {}) {
  const breaker = new CircuitBreaker({ failureThreshold, resetTimeout });
  const limiter = new TokenBucketLimiter({ capacity, refillRate });

  return async function executePanelRequest(fn, options) {
    await limiter.acquire(1);
    return breaker.execute(() => withRetry(fn, options));
  };
}

module.exports = {
  getPanelBaseUrl,
  createPanelAxios,
  createPanelExecutor,
};
