const MAX_CONCURRENCY = 3;
const MAX_QUEUE_SIZE = 500;

let queue = [];
let head = 0;
let activeCount = 0;

function compactQueue() {
  if (head === 0) return;
  if (head >= queue.length) {
    queue = [];
    head = 0;
    return;
  }
  if (head > 128 && head * 2 >= queue.length) {
    queue = queue.slice(head);
    head = 0;
  }
}

function pendingCount() {
  return queue.length - head;
}

function pump() {
  while (activeCount < MAX_CONCURRENCY && head < queue.length) {
    const task = queue[head];
    queue[head] = undefined;
    head += 1;
    compactQueue();
    activeCount += 1;
    Promise.resolve()
      .then(task)
      .catch((err) => {
        process.stderr.write(`[BackgroundEmail] send failed: ${err?.message || err}\n`);
      })
      .finally(() => {
        activeCount -= 1;
        pump();
      });
  }
}

function enqueueBackgroundEmail(taskFn) {
  if (typeof taskFn !== 'function') return false;
  if (pendingCount() >= MAX_QUEUE_SIZE) {
    queue[head] = undefined;
    head += 1;
    compactQueue();
    process.stderr.write('[BackgroundEmail] queue full; dropped oldest task\n');
  }
  queue.push(taskFn);
  pump();
  return true;
}

async function runBoundedTasks(tasks, concurrency = 5) {
  if (!Array.isArray(tasks) || tasks.length === 0) return;
  const limit = Math.max(1, Math.min(concurrency, tasks.length));
  let cursor = 0;
  const workers = Array.from({ length: limit }, async () => {
    while (cursor < tasks.length) {
      const idx = cursor;
      cursor += 1;
      try {
        await tasks[idx]();
      } catch (err) {
        process.stderr.write(`[BackgroundEmail] bounded task failed: ${err?.message || err}\n`);
      }
    }
  });
  await Promise.all(workers);
}

module.exports = {
  enqueueBackgroundEmail,
  runBoundedTasks,
};
