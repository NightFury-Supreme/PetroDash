const { refreshExchangeRates } = require('../modules/currency/currency.service');

let fxInterval = null;
let fxStartupTimer = null;

function startExchangeRatesJob() {
  if (fxInterval) return;
  fxStartupTimer = setTimeout(() => {
    refreshExchangeRates({ force: false }).catch((err) => {
      process.stderr.write(`[Job] FX startup refresh error: ${err?.message || err}\n`);
    });
  }, 10 * 1000);
  if (fxStartupTimer.unref) fxStartupTimer.unref();

  fxInterval = setInterval(() => {
    refreshExchangeRates({ force: false }).catch((err) => {
      process.stderr.write(`[Job] FX periodic refresh error: ${err?.message || err}\n`);
    });
  }, 6 * 60 * 60 * 1000);
  if (fxInterval.unref) fxInterval.unref();
  process.stdout.write('[Job] Started exchange rate refresh job (daily schedule)\n');
}

function stopExchangeRatesJob() {
  if (fxStartupTimer) {
    clearTimeout(fxStartupTimer);
    fxStartupTimer = null;
  }
  if (fxInterval) {
    clearInterval(fxInterval);
    fxInterval = null;
  }
}

module.exports = { startExchangeRatesJob, stopExchangeRatesJob };
