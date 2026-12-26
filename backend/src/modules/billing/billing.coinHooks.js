const { recordCoinTransaction } = require('./billing.wallet');
const { roundCoins } = require('./billing.pricing');

async function onCoinsChanged({ userId, delta, balanceAfter, type, description, meta = {} }) {
  const diff = roundCoins(delta);
  if (diff === 0) return;
  await recordCoinTransaction({ userId, type, amount: diff, balanceAfter, description, meta }).catch((err) => {
    process.stderr.write(`[BillingCoinHooks] Failed to record coin transaction (${type}): ${err?.message || err}\n`);
  });
}

module.exports = { onCoinsChanged };
