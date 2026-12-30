const Server = require('../../models/Server');

async function computeQueuePositions(list) {
  const queued = list.filter((s) => s.status === 'queued');
  const map = new Map();
  if (queued.length === 0) return map;
  await Promise.all(
    queued.map(async (s) => {
      const prio = Number(s.priority || 0);
      const samePriorityClause = prio === 0
        ? { $or: [{ priority: 0 }, { priority: null }, { priority: { $exists: false } }] }
        : { priority: prio };
      const ahead = await Server.countDocuments({
        status: 'queued',
        $or: [
          { priority: { $gt: prio } },
          {
            ...samePriorityClause,
            $or: [
              { createdAt: { $lt: s.createdAt } },
              { createdAt: s.createdAt, _id: { $lt: s._id } },
            ],
          },
        ],
      });
      map.set(String(s._id), ahead + 1);
    })
  );
  return map;
}

module.exports = { computeQueuePositions };
