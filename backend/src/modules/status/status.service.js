const Location = require('../../models/Location');
const UptimeLog = require('../../models/UptimeLog');
const { getOrSetCache, getCacheMany, setCache } = require('../../lib/redis');
const AppError = require('../../utils/AppError');

const STATUS_CACHE_KEY = 'api:status';
const STATUS_CACHE_TTL_SECONDS = 60;

function buildDateWindow(days = 90) {
  const dates = [];
  const base = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(base);
    d.setDate(d.getDate() - i);
    dates.push(d.toISOString().split('T')[0]);
  }
  return dates;
}

function groupLogsByNodeAndDate(uptimeLogs) {
  const byNode = new Map();
  for (let i = 0; i < uptimeLogs.length; i += 1) {
    const log = uptimeLogs[i];
    let byDate = byNode.get(log.nodeId);
    if (!byDate) {
      byDate = new Map();
      byNode.set(log.nodeId, byDate);
    }
    byDate.set(log.date, log);
  }
  return byNode;
}

function processUptimeHistory(byDate, dateWindow) {
  const history = new Array(dateWindow.length);
  let totalUp = 0;
  let totalChecks = 0;

  for (let i = 0; i < dateWindow.length; i += 1) {
    const dateStr = dateWindow[i];
    const log = byDate ? byDate.get(dateStr) : undefined;
    if (log && log.totalChecks > 0) {
      const dayUptime = (log.upChecks / log.totalChecks) * 100;
      let status = 'Operational';
      if (dayUptime < 95) status = 'Major Outage';
      else if (dayUptime < 99) status = 'Partial Outage';
      else if (dayUptime < 100) status = 'Degraded';

      const downChecks = log.totalChecks - log.upChecks;
      history[i] = {
        date: dateStr,
        status,
        uptime: dayUptime,
        downtimeMinutes: Math.round((downChecks * 30) / 60),
      };
      totalUp += log.upChecks;
      totalChecks += log.totalChecks;
    } else {
      history[i] = {
        date: dateStr,
        status: 'No Data',
        uptime: 0,
        downtimeMinutes: 0,
      };
    }
  }
  const overallUptime = totalChecks === 0 ? null : Number(((totalUp / totalChecks) * 100).toFixed(2));
  return { overallUptime, history };
}

async function computeSystemStatus() {
  const dateWindow = buildDateWindow(90);
  const dateStrLimit = dateWindow[0];

  const [locations, uptimeLogs] = await Promise.all([
    Location.find({}, { _id: 1, publicId: 1, name: 1, flag: 1 }).lean(),
    UptimeLog.find({ date: { $gte: dateStrLimit } }).select('nodeId date upChecks totalChecks').lean(),
  ]);

  const logsByNode = groupLogsByNodeAndDate(uptimeLogs);
  const { overallUptime: panelUptime, history: panelHistory } = processUptimeHistory(logsByNode.get('panel'), dateWindow);

  const pingKeys = ['ping:panel', ...locations.map((loc) => `ping:${loc.publicId}`)];
  const pingsData = await getCacheMany(pingKeys);

  const nodesData = locations.map((loc, idx) => {
    const { overallUptime, history } = processUptimeHistory(logsByNode.get(loc.publicId), dateWindow);
    const cacheData = pingsData[idx + 1];
    const ping = cacheData ? cacheData.ping : null;
    const status = ping === null ? 'No Data' : (ping !== -1 ? 'Operational' : 'Major Outage');
    return {
      id: loc.publicId,
      name: loc.name,
      region: loc.flag,
      status,
      uptime: overallUptime,
      ping,
      history,
    };
  });

  const validUptimes = [panelUptime, ...nodesData.map((n) => n.uptime)].filter((v) => v !== null);
  const globalUptime = validUptimes.length === 0
    ? null
    : Number((validUptimes.reduce((sum, v) => sum + v, 0) / validUptimes.length).toFixed(2));

  const panelCacheData = pingsData[0];
  const panelPing = panelCacheData ? panelCacheData.ping : null;
  const panelStatus = panelPing === null ? 'No Data' : (panelPing !== -1 ? 'Operational' : 'Major Outage');

  return {
    globalUptime,
    panel: {
      status: panelStatus,
      uptime: panelUptime,
      ping: panelPing,
      history: panelHistory,
    },
    nodes: nodesData,
  };
}

class StatusService {
  async getSystemStatus() {
    try {
      return await getOrSetCache(STATUS_CACHE_KEY, computeSystemStatus, STATUS_CACHE_TTL_SECONDS);
    } catch (error) {
      throw error instanceof AppError ? error : new AppError('Failed to fetch status data', 500, 'ERR_STATUS_FETCH_FAILED');
    }
  }

  async refreshSystemStatus() {
    const fresh = await computeSystemStatus();
    await setCache(STATUS_CACHE_KEY, fresh, STATUS_CACHE_TTL_SECONDS);
    return fresh;
  }
}

module.exports = new StatusService();
