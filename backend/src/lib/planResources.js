function flattenPlanResources(plan) {
  const pc = plan && plan.productContent ? plan.productContent : (plan || {});
  const rr = pc && pc.recurrentResources ? pc.recurrentResources : {};
  return {
    cpuPercent: Number(rr.cpuPercent ?? pc.cpuPercent ?? 0) || 0,
    memoryMb: Number(rr.memoryMb ?? pc.memoryMb ?? 0) || 0,
    diskMb: Number(rr.diskMb ?? pc.diskMb ?? 0) || 0,
    additionalAllocations: Number(pc.additionalAllocations || 0) || 0,
    databases: Number(pc.databases || 0) || 0,
    backups: Number(pc.backups || 0) || 0,
    coins: Number(pc.coins || 0) || 0,
    serverLimit: Number(pc.serverLimit || 0) || 0,
  };
}

function getPlanCoinBonus(plan) {
  const pc = plan && plan.productContent ? plan.productContent : (plan || {});
  return Number(pc.coins || 0) || 0;
}

function addMonthsClamped(baseDate, monthsToAdd) {
  const d = new Date(baseDate.getTime());
  const originalDay = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + monthsToAdd);
  const lastDayOfTarget = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(originalDay, lastDayOfTarget));
  return d;
}

module.exports = {
  flattenPlanResources,
  getPlanCoinBonus,
  addMonthsClamped,
};
