'use strict';

const Server = require('../models/Server');
const { getSettings } = require('../lib/settings');
const { acquireLock, releaseLock } = require('../lib/redis');
const { withLockRenewal } = require('../utils/lock');
const { getBillingConfig } = require('../modules/billing/billing.pricing');
const { meterAndBillServer } = require('../modules/billing/billing.lifecycle');
const { getCachedPowerStatesMap } = require('../modules/server/server.powerState');
const { writeAudit } = require('../middleware/audit');

const INTERVAL_MS = 60 * 1000;
const LOCK_TTL_MS = 120 * 1000;
const LOCK_KEY = 'job:hourly-billing';
let billingInterval = null;

async function runHourlyBillingSweep() {
  const lockToken = await acquireLock(LOCK_KEY, LOCK_TTL_MS);
  if (!lockToken) return;

  try {
    await withLockRenewal(LOCK_KEY, lockToken, LOCK_TTL_MS, async () => {
      const settings = await getSettings();
      const billingConfig = getBillingConfig(settings);
      if (billingConfig.mode !== 'hourly') return;

      const servers = await Server.find({
        'billing.mode': 'hourly',
        status: 'active',
        suspended: { $ne: true },
        identifier: { $exists: true, $ne: null },
      })
        .populate('owner', 'publicId pterodactylUserId coins')
        .populate('locationId', 'hourlyRate')
        .populate('eggId', 'hourlyRate')
        .lean();

      if (servers.length === 0) return;

      const powerMap = await getCachedPowerStatesMap(
        servers.map((s) => ({
          publicId: s.publicId,
          identifier: s.identifier,
          status: s.status,
          suspended: false,
          unreachable: false,
        })),
        { background: true }
      );

      const now = new Date();
      for (const server of servers) {
        try {
          const powerState = powerMap.get(server.publicId) || null;
          if (!powerState) continue;
          await meterAndBillServer(server, powerState, now, billingConfig.ratesPerHour);
        } catch (err) {
          process.stderr.write(`[HourlyBilling] meter failed for ${server.publicId}: ${err.message}\n`);
          await writeAudit('system', 'server.billing.meter_failed', 'server', server.publicId, {
            error: err.message,
            category: 'system_event',
          }).catch((audErr) => process.stderr.write(`[HourlyBilling] audit error: ${audErr.message}\n`));
        }
      }
    });
  } catch (err) {
    process.stderr.write(`[HourlyBilling] sweep failed: ${err.message}\n`);
    await writeAudit('system', 'system.billing.sweep_failed', 'billing', 'billing', {
      error: err.message,
      category: 'system_event',
    }).catch((audErr) => process.stderr.write(`[HourlyBilling] audit error: ${audErr.message}\n`));
  } finally {
    await releaseLock(LOCK_KEY, lockToken);
  }
}

let billingStartupTimer = null;

function startHourlyBillingJob() {
  if (billingInterval || billingStartupTimer) return;
  billingStartupTimer = setTimeout(() => {
    billingStartupTimer = null;
    runHourlyBillingSweep();
  }, 15000);
  if (billingStartupTimer.unref) billingStartupTimer.unref();
  billingInterval = setInterval(runHourlyBillingSweep, INTERVAL_MS);
  if (billingInterval.unref) billingInterval.unref();
  process.stdout.write('[Job] Started Pay-As-You-Go billing job (runs every 60 seconds)\n');
}

function stopHourlyBillingJob() {
  if (billingStartupTimer) {
    clearTimeout(billingStartupTimer);
    billingStartupTimer = null;
  }
  if (billingInterval) {
    clearInterval(billingInterval);
    billingInterval = null;
  }
}

module.exports = {
  runHourlyBillingSweep,
  startHourlyBillingJob,
  stopHourlyBillingJob,
};
