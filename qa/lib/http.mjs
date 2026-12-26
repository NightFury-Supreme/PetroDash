import { execFileSync } from 'node:child_process';

export function createReporter(suite) {
  const results = [];
  let passed = 0;
  let failed = 0;
  let skipped = 0;

  function record(name, status, detail = '') {
    if (status === 'PASS') passed += 1;
    else if (status === 'FAIL') failed += 1;
    else skipped += 1;
    results.push({ name, status, detail: String(detail) });
    const tag = status === 'PASS' ? 'PASS' : status === 'FAIL' ? 'FAIL' : 'SKIP';
    console.log(`[${suite}][${tag}] ${name}${detail ? ` - ${detail}` : ''}`);
  }

  function check(name, condition, detail = '') {
    record(name, condition ? 'PASS' : 'FAIL', detail);
    return Boolean(condition);
  }

  function skip(name, reason) {
    record(name, 'SKIP', reason);
  }

  function summary() {
    return { suite, passed, failed, skipped, results };
  }

  return { record, check, skip, summary };
}

export async function apiRequest(baseUrl, path, { method = 'GET', token = null, body = undefined, headers = {}, timeoutMs = 30000 } = {}) {
  const reqHeaders = { Accept: 'application/json', ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  let payload;
  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: reqHeaders,
      body: payload,
      signal: controller.signal,
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: res.status, headers: res.headers, data, ok: res.ok };
  } finally {
    clearTimeout(timer);
  }
}

export async function pteroRequest(baseUrl, apiKey, path, { method = 'GET', body = undefined, timeoutMs = 20000 } = {}) {
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    Accept: 'Application/vnd.pterodactyl.v1+json',
  };
  let payload;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/application${path}`, {
      method,
      headers,
      body: payload,
      signal: controller.signal,
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: res.status, data, ok: res.ok };
  } finally {
    clearTimeout(timer);
  }
}

function buildRateLimitRedisScript(shouldDelete) {
  return [
    'const Redis=require("ioredis");',
    '(async()=>{',
    'const r=new Redis(process.env.REDIS_URL||"redis://redis:6379");',
    'let cursor="0";',
    'let total=0;',
    'do{',
    'const [next,keys]=await r.scan(cursor,"MATCH","rl*","COUNT",100);',
    'cursor=next;',
    'if(keys.length){',
    'total+=keys.length;',
    shouldDelete ? 'await r.del(...keys);' : '',
    '}',
    '}while(cursor!=="0");',
    'console.log(total);',
    'await r.quit();',
    '})().catch(e=>{console.error(e);process.exit(1);});',
  ].join('');
}

export async function clearRedisRateLimits() {
  const composeFile = process.env.COMPOSE_FILE || 'qa/docker-compose.qa.yml';
  const script = buildRateLimitRedisScript(true);
  try {
    const out = execFileSync(
      'docker',
      ['compose', '-f', composeFile, 'exec', '-T', 'backend', 'node', '-e', script],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    ).trim();
    return Number(out) || 0;
  } catch (err) {
    process.stderr.write(`[qa/http] clearRedisRateLimits failed: ${err?.message || err}\n`);
    return 0;
  }
}

export async function countRedisRateLimitKeys() {
  const composeFile = process.env.COMPOSE_FILE || 'qa/docker-compose.qa.yml';
  const script = buildRateLimitRedisScript(false);
  const out = execFileSync(
    'docker',
    ['compose', '-f', composeFile, 'exec', '-T', 'backend', 'node', '-e', script],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  ).trim();
  return Number(out) || 0;
}

export async function waitForMailpitMessage(mailpitUrl, recipientEmail, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${mailpitUrl.replace(/\/$/, '')}/api/v1/messages`);
      if (res.ok) {
        const json = await res.json();
        const found = (json.messages || []).find((m) =>
          (m.To || []).some((t) => String(t.Address || '').toLowerCase() === recipientEmail.toLowerCase())
        );
        if (found) return found;
      }
    } catch {
      return null;
    }
    await new Promise((r) => setTimeout(r, 750));
  }
  return null;
}
