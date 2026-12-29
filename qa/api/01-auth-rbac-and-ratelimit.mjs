import {
  apiRequest,
  clearRedisRateLimits,
  countRedisRateLimitKeys,
  createReporter,
  waitForMailpitMessage,
} from '../lib/http.mjs';

const SIGNED_OUT_ENDPOINTS = [
  '/api/auth/me',
  '/api/servers',
  '/api/servers/usage',
  '/api/servers/capabilities',
  '/api/billing/config',
  '/api/billing/summary',
  '/api/billing/transactions',
  '/api/shop',
  '/api/gifts/mine',
  '/api/tickets/mine',
  '/api/tickets/counts',
  '/api/tickets/categories',
  '/api/payments',
  '/api/user/plans',
  '/api/referrals/me',
  '/api/earn',
  '/api/panel',
  '/api/admin/stats',
  '/api/admin/users',
  '/api/admin/servers',
  '/api/admin/eggs',
  '/api/admin/locations',
  '/api/admin/plans',
  '/api/admin/coupons',
  '/api/admin/gifts',
  '/api/admin/tickets',
  '/api/admin/logs',
  '/api/admin/settings/brand',
  '/api/admin/settings/localization',
  '/api/admin/settings/auth',
  '/api/admin/settings/email',
  '/api/admin/settings/paypal',
  '/api/admin/settings/razorpay',
  '/api/admin/billing/overview',
  '/api/admin/billing/settings',
  '/api/admin/updates/status',
  '/api/admin/updates/settings',
  '/api/admin/updates/check',
];

const ADMIN_ONLY_GET = [
  '/api/admin/stats',
  '/api/admin/users',
  '/api/admin/servers',
  '/api/admin/servers/queue',
  '/api/admin/eggs',
  '/api/admin/eggs/categories',
  '/api/admin/locations',
  '/api/admin/plans',
  '/api/admin/plans/categories',
  '/api/admin/coupons',
  '/api/admin/gifts',
  '/api/admin/shop',
  '/api/admin/tickets',
  '/api/admin/tickets/counts',
  '/api/admin/tickets/settings/categories',
  '/api/admin/logs',
  '/api/admin/payments/ledger',
  '/api/admin/earn',
  '/api/admin/settings/brand',
  '/api/admin/settings/localization',
  '/api/admin/settings/auth',
  '/api/admin/settings/email',
  '/api/admin/settings/resources',
  '/api/admin/settings/referrals',
  '/api/admin/settings/adsense',
  '/api/admin/settings/paypal',
  '/api/admin/settings/razorpay',
  '/api/admin/billing/overview',
  '/api/admin/billing/settings',
  '/api/admin/updates/status',
  '/api/admin/updates/settings',
  '/api/admin/updates/check',
];

export async function runAuthRbacAndRateLimit(state) {
  const r = createReporter('auth-rbac-ratelimit');
  const { apiBase, adminEmail, adminPassword } = state;
  const mailpitUrl = process.env.QA_MAILPIT_URL || 'http://127.0.0.1:8025';

  const health = await apiRequest(apiBase, '/api/health');
  r.check(
    'GET /api/health returns ok with mongo connected and redis ready',
    health.status === 200 && health.data?.mongo === 'connected' && health.data?.redis === 'ready',
    `status=${health.status} body=${JSON.stringify(health.data)}`
  );

  for (const ep of ['/api/config', '/api/plans', '/api/status']) {
    const res = await apiRequest(apiBase, ep);
    r.check(`Public ${ep} returns 200`, res.status === 200, `status=${res.status}`);
  }

  let unauthFails = [];
  for (const ep of SIGNED_OUT_ENDPOINTS) {
    const res = await apiRequest(apiBase, ep);
    if (res.status !== 401) unauthFails.push(`${ep}:${res.status}`);
  }
  r.check(`Signed-out 401 wall (${SIGNED_OUT_ENDPOINTS.length} protected routes)`, unauthFails.length === 0, unauthFails.join(', ') || `${SIGNED_OUT_ENDPOINTS.length}/${SIGNED_OUT_ENDPOINTS.length} returned 401`);

  await clearRedisRateLimits();

  const weakReg = await apiRequest(apiBase, '/api/auth/register', {
    method: 'POST',
    body: {
      email: `qa_weak_${Date.now().toString(36)}@test.local`,
      username: `qawk${Date.now().toString(36)}`.slice(0, 18),
      firstName: 'QA',
      lastName: 'Weak',
      password: 'Password1!',
    },
  });
  r.check('Weak password under 12 chars rejected on register (400)', weakReg.status === 400, `status=${weakReg.status}`);

  const stamp = Date.now().toString(36);
  const memberEmail = `qa_member_${stamp}@test.local`;
  const memberUsername = `qambr${stamp}`.slice(0, 18);
  const memberPassword = 'Str0ng!Vault#987';
  const reg = await apiRequest(apiBase, '/api/auth/register', {
    method: 'POST',
    body: {
      email: memberEmail,
      username: memberUsername,
      firstName: 'QA',
      lastName: 'Member',
      password: memberPassword,
    },
  });
  r.check('Real member registration succeeds (200/201)', reg.status === 200 || reg.status === 201, `status=${reg.status}`);
  const memberToken = reg.data?.token || '';
  const memberId = reg.data?.user?.id || '';

  const mailMsg = await waitForMailpitMessage(mailpitUrl, memberEmail, 10000);
  if (mailMsg) {
    r.check('Real SMTP welcome/verification mail delivered to Mailpit', true, `subject=${mailMsg.Subject}`);
  } else {
    r.check('Real SMTP welcome/verification mail delivered to Mailpit', false, 'No email received in Mailpit within 10s');
  }

  const adminLogin = await apiRequest(apiBase, '/api/auth/login', {
    method: 'POST',
    body: { emailOrUsername: adminEmail, password: adminPassword },
  });
  r.check('Admin login succeeds (200)', adminLogin.status === 200 && Boolean(adminLogin.data?.token), `status=${adminLogin.status}`);
  const adminToken = adminLogin.data?.token || '';

  let adminBad = [];
  for (const ep of ADMIN_ONLY_GET) {
    const res = await apiRequest(apiBase, ep, { token: adminToken });
    if (res.status !== 200) adminBad.push(`${ep}:${res.status}`);
  }
  r.check(`Admin RBAC GET sweep (${ADMIN_ONLY_GET.length} admin routes)`, adminBad.length === 0, adminBad.join(', ') || `${ADMIN_ONLY_GET.length}/${ADMIN_ONLY_GET.length} returned 200`);

  let memberLeak = [];
  for (const ep of ADMIN_ONLY_GET) {
    const res = await apiRequest(apiBase, ep, { token: memberToken });
    if (res.status !== 403) memberLeak.push(`${ep}:${res.status}`);
  }
  r.check(`Member RBAC 403 wall (${ADMIN_ONLY_GET.length} admin routes)`, memberLeak.length === 0, memberLeak.join(', ') || `${ADMIN_ONLY_GET.length}/${ADMIN_ONLY_GET.length} returned 403`);

  const wrongPass = await apiRequest(apiBase, '/api/auth/login', {
    method: 'POST',
    body: { emailOrUsername: adminEmail, password: 'wrong-password-audit-check' },
  });
  r.check('Wrong password returns 401', wrongPass.status === 401, `status=${wrongPass.status}`);

  let failedLog = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 5500 : 2500));
    const pageSize = 20 + attempt;
    const logsRes = await apiRequest(apiBase, `/api/admin/logs?page=1&pageSize=${pageSize}&q=auth.login.failed`, { token: adminToken });
    const rows = logsRes.data?.list || logsRes.data?.items || logsRes.data?.logs || [];
    failedLog = rows.find((l) => l.action === 'auth.login.failed') || null;
    if (failedLog) break;
  }
  r.check(
    'Failed login audit log stores success=false and statusCode=401',
    Boolean(failedLog && failedLog.success === false && failedLog.statusCode === 401),
    failedLog ? `success=${failedLog.success} statusCode=${failedLog.statusCode}` : 'No auth.login.failed log found'
  );

  await clearRedisRateLimits();
  let got429 = false;
  let retryAfter = '';
  for (let i = 0; i < 14; i += 1) {
    const attempt = await apiRequest(apiBase, '/api/auth/login', {
      method: 'POST',
      headers: { 'User-Agent': 'PetroDash-QA-RateLimit' },
      body: { emailOrUsername: adminEmail, password: `bad-rl-pass-${i}` },
    });
    if (attempt.status === 429 && attempt.data?.error === 'ERR_RATE_LIMIT') {
      got429 = true;
      retryAfter = attempt.headers.get('retry-after') || '';
      break;
    }
  }
  r.check('Login rate limiter enforces 429 ERR_RATE_LIMIT with Retry-After', got429 && Boolean(retryAfter), `got429=${got429} retryAfter=${retryAfter}`);

  const rlKeysBefore = await countRedisRateLimitKeys();
  r.check('Redis stores active rl* rate-limit keys', rlKeysBefore > 0, `keys=${rlKeysBefore}`);

  await clearRedisRateLimits();
  const rlKeysAfter = await countRedisRateLimitKeys();
  r.check('Redis rl* rate-limit cache cleared cleanly', rlKeysAfter === 0, `remaining=${rlKeysAfter}`);

  const recoveredLogin = await apiRequest(apiBase, '/api/auth/login', {
    method: 'POST',
    headers: { 'User-Agent': 'PetroDash-QA-RateLimit' },
    body: { emailOrUsername: adminEmail, password: adminPassword },
  });
  r.check('Login immediately recovers after clearing Redis rate limit', recoveredLogin.status === 200, `status=${recoveredLogin.status}`);

  return {
    report: r.summary(),
    adminToken: recoveredLogin.data?.token || adminToken,
    memberToken,
    memberId,
    memberEmail,
    memberUsername,
    memberPassword,
  };
}
