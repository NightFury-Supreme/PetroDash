const AppError = require('./AppError');

class TokenBucketLimiter {
  constructor(options = {}) {
    this.capacity = Math.max(1, Number(options.capacity) || 180);
    this.refillRate = Math.max(0.01, Number(options.refillRate) || 3);
    this.maxQueueSize = Math.max(0, Math.floor(Number(options.maxQueueSize ?? 100)));
    this.maxWaitMs = Math.max(100, Math.floor(Number(options.maxWaitMs ?? 5000)));
    this.tokens = this.capacity;
    this.lastRefill = Date.now();
    this.queue = [];
    this._timer = null;
  }

  _refill(now = Date.now()) {
    const elapsedSeconds = (now - this.lastRefill) / 1000;
    if (elapsedSeconds > 0) {
      this.tokens = Math.min(this.capacity, this.tokens + elapsedSeconds * this.refillRate);
      this.lastRefill = now;
    }
  }

  _rateLimitedError() {
    return AppError.tooManyRequests('External service rate limit exceeded', 'ERR_PANEL_RATE_LIMITED');
  }

  _scheduleDrain() {
    if (this._timer || this.queue.length === 0) return;
    const now = Date.now();
    const head = this.queue[0];
    const needed = Math.max(0, head.count - this.tokens);
    const tokenWaitMs = needed > 0 ? Math.ceil((needed / this.refillRate) * 1000) : 0;
    const deadlineWaitMs = Math.max(0, head.deadline - now);
    const delayMs = Math.max(5, Math.min(tokenWaitMs || 5, deadlineWaitMs || 5, 1000));
    this._timer = setTimeout(() => {
      this._timer = null;
      this._drain();
    }, delayMs);
    if (typeof this._timer.unref === 'function') this._timer.unref();
  }

  _drain() {
    const now = Date.now();
    this._refill(now);
    while (this.queue.length > 0) {
      const head = this.queue[0];
      if (now >= head.deadline) {
        this.queue.shift();
        head.reject(this._rateLimitedError());
        continue;
      }
      if (this.tokens >= head.count) {
        this.queue.shift();
        this.tokens -= head.count;
        head.resolve(true);
        continue;
      }
      break;
    }
    this._scheduleDrain();
  }

  tryConsume(count = 1) {
    if (this.queue.length > 0) return false;
    this._refill();
    if (this.tokens >= count) {
      this.tokens -= count;
      return true;
    }
    return false;
  }

  acquire(count = 1) {
    const neededCount = Math.max(1, Number(count) || 1);
    if (neededCount > this.capacity) {
      return Promise.reject(this._rateLimitedError());
    }
    if (this.tryConsume(neededCount)) {
      return Promise.resolve(true);
    }
    if (this.queue.length >= this.maxQueueSize) {
      return Promise.reject(this._rateLimitedError());
    }
    const deadline = Date.now() + this.maxWaitMs;
    return new Promise((resolve, reject) => {
      this.queue.push({ count: neededCount, resolve, reject, deadline });
      this._scheduleDrain();
    });
  }

  get pendingCount() {
    return this.queue.length;
  }

  get availableTokens() {
    this._refill();
    return this.tokens;
  }
}

module.exports = TokenBucketLimiter;
