const AppError = require('./AppError');

class CircuitBreaker {
  constructor(options = {}) {
    this.failureThreshold = options.failureThreshold || 5;
    this.resetTimeout = options.resetTimeout || 30000;
    this.halfOpenSuccessThreshold = options.halfOpenSuccessThreshold || 2;
    this.state = 'CLOSED';
    this.failureCount = 0;
    this.successCount = 0;
    this.halfOpenInFlight = false;
    this.nextAttempt = Date.now();
  }

  async execute(fn) {
    let isProbe = false;
    if (this.state === 'OPEN') {
      if (Date.now() >= this.nextAttempt) {
        this.state = 'HALF_OPEN';
        this.failureCount = 0;
        this.successCount = 0;
        this.halfOpenInFlight = false;
      } else {
        throw AppError.serviceUnavailable('External service is temporarily unavailable', 'ERR_PANEL_UNAVAILABLE');
      }
    }

    if (this.state === 'HALF_OPEN') {
      if (this.halfOpenInFlight) {
        throw AppError.serviceUnavailable('External service is temporarily unavailable', 'ERR_PANEL_UNAVAILABLE');
      }
      this.halfOpenInFlight = true;
      isProbe = true;
    }

    try {
      const result = await fn();
      this._onSuccess();
      return result;
    } catch (err) {
      this._onFailure(err);
      throw err;
    } finally {
      if (isProbe) this.halfOpenInFlight = false;
    }
  }

  _onSuccess() {
    if (this.state === 'HALF_OPEN') {
      this.successCount++;
      if (this.successCount >= this.halfOpenSuccessThreshold) {
        this.state = 'CLOSED';
        this.failureCount = 0;
        this.successCount = 0;
        this.halfOpenInFlight = false;
      }
    } else if (this.state === 'CLOSED') {
      this.failureCount = 0;
    }
  }

  _onFailure(err) {
    const status = err?.response?.status;
    const isNetworkOr5xx = !status || (status >= 500 && status <= 599);
    if (!isNetworkOr5xx) return;

    this.failureCount++;
    if (this.state === 'HALF_OPEN' || this.failureCount >= this.failureThreshold) {
      this.state = 'OPEN';
      this.halfOpenInFlight = false;
      this.nextAttempt = Date.now() + this.resetTimeout;
    }
  }

  isBlocking() {
    if (this.state === 'OPEN') return Date.now() < this.nextAttempt;
    if (this.state === 'HALF_OPEN') return this.halfOpenInFlight;
    return false;
  }

  getState() {
    return this.state;
  }
}

module.exports = CircuitBreaker;
