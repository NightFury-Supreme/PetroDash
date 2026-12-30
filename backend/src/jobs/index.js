'use strict';

const { startSyncJob, stopSyncJob } = require('./syncPendingUsers');
const { startDeletionSyncJob, stopDeletionSyncJob } = require('./syncPendingDeletions');
const { startUpdateSyncJob, stopUpdateSyncJob } = require('./syncPendingUpdates');
const { startQueuedServersJob, stopQueuedServersJob } = require('./syncQueuedServers');
const { startPruneLogsJob, stopPruneLogsJob } = require('./pruneAuditLogs');
const { startCancelAbandonedPaymentsJob, stopCancelAbandonedPaymentsJob } = require('./cancelAbandonedPayments');
const { startComplianceJob, stopComplianceJob } = require('./serverComplianceCheck');
const { startServerReconciliationJob, stopServerReconciliationJob } = require('./serverReconciliationJob');
const { startAutoUnsuspendJob, stopAutoUnsuspendJob } = require('./autoUnsuspendServers');
const { startHourlyBillingJob, stopHourlyBillingJob } = require('./hourlyBillingJob');
const { startServerRenewalJob, stopServerRenewalJob } = require('./serverRenewalJob');
const { startAutoUpdateJob, stopAutoUpdateJob } = require('./autoUpdateJob');
const { startExchangeRatesJob, stopExchangeRatesJob } = require('./refreshExchangeRatesJob');
const { startEmailRemindersJob, stopEmailRemindersJob } = require('./emailRemindersJob');
const { startServerPurgeJob, stopServerPurgeJob } = require('./serverPurgeJob');

function startBackgroundJobs() {
  startSyncJob();
  startDeletionSyncJob();
  startUpdateSyncJob();
  startQueuedServersJob();
  startPruneLogsJob();
  startCancelAbandonedPaymentsJob();
  startComplianceJob();
  startServerReconciliationJob();
  startAutoUnsuspendJob();
  startHourlyBillingJob();
  startServerRenewalJob();
  startAutoUpdateJob();
  startExchangeRatesJob();
  startEmailRemindersJob();
  startServerPurgeJob();
}

function stopBackgroundJobs() {
  stopSyncJob();
  stopDeletionSyncJob();
  stopUpdateSyncJob();
  stopQueuedServersJob();
  stopPruneLogsJob();
  stopCancelAbandonedPaymentsJob();
  stopComplianceJob();
  stopServerReconciliationJob();
  stopAutoUnsuspendJob();
  stopHourlyBillingJob();
  stopServerRenewalJob();
  stopAutoUpdateJob();
  stopExchangeRatesJob();
  stopEmailRemindersJob();
  stopServerPurgeJob();
}

module.exports = {
  startBackgroundJobs,
  stopBackgroundJobs,
};
