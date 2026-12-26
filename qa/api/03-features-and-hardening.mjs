import { apiRequest, clearRedisRateLimits, createReporter } from '../lib/http.mjs';

export async function runFeaturesAndHardening(state, auth) {
  const r = createReporter('features-hardening');
  const { apiBase } = state;
  const { adminToken } = auth;
  const parsedApiBase = new URL(apiBase);
  if (parsedApiBase.protocol !== 'http:' && parsedApiBase.protocol !== 'https:') {
    throw new Error('Invalid QA API base URL protocol');
  }
  const safeApiBase = parsedApiBase.origin;

  await clearRedisRateLimits();

  const stamp = Date.now().toString(36);
  const featEmail = `qa_feat_${stamp}@test.local`;
  const featUser = `qafeat${stamp}`.slice(0, 18);
  const otherEmail = `qa_other_${stamp}@test.local`;
  const otherUser = `qaoth${stamp}`.slice(0, 18);
  const pw = 'Str0ng!Vault#987';

  const reg1 = await apiRequest(apiBase, '/api/auth/register', {
    method: 'POST',
    body: { email: featEmail, username: featUser, firstName: 'QA', lastName: 'One', password: pw },
  });
  const reg2 = await apiRequest(apiBase, '/api/auth/register', {
    method: 'POST',
    body: { email: otherEmail, username: otherUser, firstName: 'QA', lastName: 'Two', password: pw },
  });
  const t1 = reg1.data?.token || '';
  const t2 = reg2.data?.token || '';
  const u1Id = reg1.data?.user?.id || '';
  const u2Id = reg2.data?.user?.id || '';
  r.check('Created two member accounts for cross-account & txn QA', Boolean(t1 && t2), `u1=${reg1.status} u2=${reg2.status}`);

  const giftCode = `QAGIFT${stamp.toUpperCase()}`;
  const mkGift = await apiRequest(apiBase, '/api/admin/gifts', {
    method: 'POST',
    token: adminToken,
    body: { code: giftCode, rewards: { coins: 50 }, maxRedemptions: 2, enabled: true },
  });
  const giftId = mkGift.data?.gift?.id || mkGift.data?.id || '';
  const dupGift = await apiRequest(apiBase, '/api/admin/gifts', {
    method: 'POST',
    token: adminToken,
    body: { code: giftCode, rewards: { coins: 50 }, maxRedemptions: 2, enabled: true },
  });
  r.check('Admin gift create (200/201) and duplicate rejected (409)', (mkGift.status === 200 || mkGift.status === 201) && dupGift.status === 409, `create=${mkGift.status} dup=${dupGift.status}`);

  const regexGift = await apiRequest(apiBase, '/api/admin/gifts?search=%5Bunclosed', { token: adminToken });
  r.check('Gift search escapes invalid regex safely (200)', regexGift.status === 200, `status=${regexGift.status}`);

  const redeem = await apiRequest(apiBase, '/api/gifts/redeem', { method: 'POST', token: t1, body: { code: giftCode } });
  r.check('Member gift redemption succeeds via MongoDB rs0 txn', redeem.status === 200, `status=${redeem.status}`);

  const badCoupon = await apiRequest(apiBase, '/api/admin/coupons', {
    method: 'POST',
    token: adminToken,
    body: { code: `BAD${stamp.toUpperCase()}`, type: 'percentage', value: 150, maxRedemptions: 5 },
  });
  r.check('Coupon percentage > 100 returns 400 (not 500)', badCoupon.status === 400, `status=${badCoupon.status} err=${badCoupon.data?.error}`);

  const fixedCode = `FIX${stamp.toUpperCase()}`;
  const fixedCoupon = await apiRequest(apiBase, '/api/admin/coupons', {
    method: 'POST',
    token: adminToken,
    body: { code: fixedCode, type: 'fixed', value: 500, maxRedemptions: 5 },
  });
  const couponId = fixedCoupon.data?.coupon?.id || fixedCoupon.data?.id || '';
  const switchPct = await apiRequest(apiBase, `/api/admin/coupons/${couponId}`, {
    method: 'PUT',
    token: adminToken,
    body: { type: 'percentage' },
  });
  r.check('Coupon fixed(500) -> percentage switch blocked (400)', switchPct.status === 400, `status=${switchPct.status} err=${switchPct.data?.error}`);
  if (couponId) await apiRequest(apiBase, `/api/admin/coupons/${couponId}`, { method: 'DELETE', token: adminToken });

  const badPaypal = await apiRequest(apiBase, '/api/admin/settings/paypal', {
    method: 'PATCH',
    token: adminToken,
    body: { returnUrl: 'javascript:alert(1)' },
  });
  r.check('PayPal javascript: URL rejected (400)', badPaypal.status === 400, `status=${badPaypal.status} err=${badPaypal.data?.error}`);

  const svgForm = new FormData();
  svgForm.append('icon', new Blob(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], { type: 'image/svg+xml' }), 'xss.svg');
  const svgRes = await fetch(`${safeApiBase}/api/upload/icon?type=eggs`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: svgForm,
  });
  r.check('Upload API rejects SVG image (400)', svgRes.status === 400, `status=${svgRes.status}`);

  const tktRes = await apiRequest(apiBase, '/api/tickets', {
    method: 'POST',
    token: t1,
    body: {
      title: `QA_API_Ticket_${stamp}`,
      category: 'general',
      priority: 'high',
      message: 'Hello <img src=x onerror=alert(1)> QA ticket',
    },
  });
  const ticketId = tktRes.data?.ticket?.id || tktRes.data?.id || '';
  r.check('Member ticket creation succeeds (200/201)', (tktRes.status === 200 || tktRes.status === 201) && Boolean(ticketId), `status=${tktRes.status}`);

  const crossGet = await apiRequest(apiBase, `/api/tickets/${ticketId}`, { token: t2 });
  const crossMsg = await apiRequest(apiBase, `/api/tickets/${ticketId}/messages`, { token: t2 });
  r.check('Cross-account ticket read & messages blocked (403)', crossGet.status === 403 && crossMsg.status === 403, `get=${crossGet.status} msg=${crossMsg.status}`);

  const nonAdminAssign = await apiRequest(apiBase, `/api/admin/tickets/${ticketId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { assignee: u2Id },
  });
  r.check('Non-admin ticket assignee rejected (400)', nonAdminAssign.status === 400, `status=${nonAdminAssign.status} err=${nonAdminAssign.data?.error}`);

  await apiRequest(apiBase, `/api/admin/tickets/${ticketId}/messages`, {
    method: 'POST',
    token: adminToken,
    body: { body: 'Internal secret note', internal: true },
  });
  const mbrMsgs = await apiRequest(apiBase, `/api/tickets/${ticketId}/messages`, { token: t1 });
  const sawInternal = (mbrMsgs.data?.messages || []).some((m) => m.internal || m.isInternal || String(m.body).includes('Internal secret note'));
  r.check('Internal admin note hidden from member messages endpoint', !sawInternal, `sawInternal=${sawInternal}`);

  const softDel = await apiRequest(apiBase, `/api/admin/tickets/${ticketId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { deletedByUser: true },
  });
  const restore = await apiRequest(apiBase, `/api/admin/tickets/${ticketId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { deletedByUser: false },
  });
  r.check('Admin ticket soft-delete and restore succeed', softDel.status === 200 && restore.status === 200, `del=${softDel.status} res=${restore.status}`);

  const badBillingLimits = await apiRequest(apiBase, '/api/admin/billing/settings', {
    method: 'PATCH',
    token: adminToken,
    body: { billing: { limits: { minMemoryMb: 4096, maxMemoryMb: 512 } } },
  });
  const badBillingTopUp = await apiRequest(apiBase, '/api/admin/billing/settings', {
    method: 'PATCH',
    token: adminToken,
    body: { billing: { topUp: { minAmount: 500, maxAmount: 10 } } },
  });
  const billingCfg = await apiRequest(apiBase, '/api/billing/config', { token: t1 });
  const billingSummary = await apiRequest(apiBase, '/api/billing/summary', { token: t1 });
  const billingTx = await apiRequest(apiBase, '/api/billing/transactions', { token: t1 });
  r.check(
    'Billing endpoints respond and reject inverted bounds (400)',
    badBillingLimits.status === 400 &&
      badBillingTopUp.status === 400 &&
      billingCfg.status === 200 &&
      billingSummary.status === 200 &&
      billingTx.status === 200,
    `limits=${badBillingLimits.status} topUp=${badBillingTopUp.status} cfg=${billingCfg.status} summary=${billingSummary.status} tx=${billingTx.status}`
  );

  const updStatus = await apiRequest(apiBase, '/api/admin/updates/status', { token: adminToken });
  const badUpdSettings = await apiRequest(apiBase, '/api/admin/updates/settings', {
    method: 'PATCH',
    token: adminToken,
    body: { autoUpdateEnabled: 'yes' },
  });
  const badUpdVersion = await apiRequest(apiBase, '/api/admin/updates/apply', {
    method: 'POST',
    token: adminToken,
    body: { targetVersion: 'not-a-semver!!' },
  });
  r.check(
    'System Updates API returns status and rejects invalid payloads (400)',
    updStatus.status === 200 && badUpdSettings.status === 400 && badUpdVersion.status === 400,
    `status=${updStatus.status} badSettings=${badUpdSettings.status} badVer=${badUpdVersion.status}`
  );

  const actRes = await apiRequest(apiBase, '/api/activity?page=1&limit=20', { token: t1 });
  const actItems = actRes.data?.items || actRes.data?.logs || actRes.data?.activities || [];
  const leakedMeta = actItems.some((item) => {
    const m = item?.meta || {};
    return 'stack' in m || 'smtpError' in m || 'panelError' in m;
  });
  r.check(
    'User activity API strips private admin error fields',
    actRes.status === 200 && !leakedMeta,
    `status=${actRes.status} leakedMeta=${leakedMeta}`
  );

  if (process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET) {
    const pp = await apiRequest(apiBase, '/api/paypal/test', { token: adminToken });
    r.check('Live PayPal sandbox credentials test', pp.status === 200, `status=${pp.status}`);
  } else {
    r.skip('Live PayPal sandbox & webhook test', 'Set PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_WEBHOOK_ID, CLOUDFLARE_TUNNEL_TOKEN, QA_PUBLIC_URL');
  }

  if (process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET) {
    const dc = await fetch(`${safeApiBase}/api/oauth/discord`, { redirect: 'manual' });
    let dcHost = '';
    try { dcHost = new URL(String(dc.headers.get('location') || '')).hostname.toLowerCase(); } catch { dcHost = ''; }
    const dcOk = dc.status === 302 && (dcHost === 'discord.com' || dcHost.endsWith('.discord.com'));
    r.check('Discord OAuth redirect configured', dcOk, `status=${dc.status} host=${dcHost}`);
  } else {
    r.skip('Live Discord OAuth redirect test', 'Set DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET');
  }

  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    const gg = await fetch(`${safeApiBase}/api/oauth/google`, { redirect: 'manual' });
    let ggHost = '';
    try { ggHost = new URL(String(gg.headers.get('location') || '')).hostname.toLowerCase(); } catch { ggHost = ''; }
    const ggOk = gg.status === 302 && ggHost === 'accounts.google.com';
    r.check('Google OAuth redirect configured', ggOk, `status=${gg.status} host=${ggHost}`);
  } else {
    r.skip('Live Google OAuth redirect test', 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET');
  }

  if (process.env.LINKVERTISE_TOKEN && process.env.LINKVERTISE_URL) {
    const earnRes = await apiRequest(apiBase, '/api/earn', { token: t1 });
    r.check(
      'Linkvertise earn method enabled with URL configured',
      earnRes.status === 200 && earnRes.data?.config?.linkvertise?.enabled === true && Boolean(earnRes.data?.config?.linkvertise?.url),
      `status=${earnRes.status}`
    );
  } else {
    r.skip('Live Linkvertise anti-bypass test', 'Set LINKVERTISE_TOKEN and LINKVERTISE_URL');
  }

  if (giftId) await apiRequest(apiBase, `/api/admin/gifts/${giftId}`, { method: 'DELETE', token: adminToken });
  if (ticketId) await apiRequest(apiBase, `/api/admin/tickets/${ticketId}`, { method: 'DELETE', token: adminToken });
  if (u1Id) await apiRequest(apiBase, `/api/admin/users/${u1Id}`, { method: 'DELETE', token: adminToken });
  if (u2Id) await apiRequest(apiBase, `/api/admin/users/${u2Id}`, { method: 'DELETE', token: adminToken });

  return r.summary();
}
