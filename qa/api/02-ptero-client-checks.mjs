import { apiRequest } from '../lib/http.mjs';

export async function runClientApiChecks(r, { apiBase, adminToken, memberToken, serverId, pteroClientKey }) {
  if (!pteroClientKey) {
    r.check('Real Client API runtime/power/websocket checks', false, 'PTERO_CLIENT_API_KEY is required');
    return;
  }

  const badPowerRes = await apiRequest(apiBase, `/api/servers/${serverId}/power`, {
    method: 'POST',
    token: memberToken,
    body: { signal: 'invalid_signal' },
  });
  r.check('Invalid power signal is rejected with 400', badPowerRes.status === 400, `status=${badPowerRes.status}`);

  const resStats = await apiRequest(apiBase, `/api/servers/${serverId}/resources`, {
    token: memberToken,
  });
  r.check(
    'Member GET /resources returns live Wings runtime metrics',
    resStats.status === 200 && typeof resStats.data?.currentState === 'string' && typeof resStats.data?.resources?.memoryBytes === 'number',
    `status=${resStats.status} state=${resStats.data?.currentState}`
  );

  const crossRes = await apiRequest(apiBase, `/api/servers/${serverId}/resources`, {
    token: adminToken,
  });
  r.check('Member /resources route enforces ownership isolation', crossRes.status === 404, `status=${crossRes.status}`);

  const wsRes = await apiRequest(apiBase, `/api/servers/${serverId}/websocket`, {
    token: memberToken,
  });
  r.check('Member GET /websocket is blocked by requireAdmin (403)', wsRes.status === 403, `status=${wsRes.status}`);

  const detailsRes = await apiRequest(apiBase, `/api/servers/${serverId}/details`, {
    token: memberToken,
  });
  r.check(
    'Member GET /details returns managed server details',
    detailsRes.status === 200 && Boolean(detailsRes.data?.serverId || detailsRes.data?.id || detailsRes.data?.server?.id),
    `status=${detailsRes.status}`
  );

  const adminPowerRes = await apiRequest(apiBase, `/api/admin/servers/${serverId}/power`, {
    method: 'POST',
    token: adminToken,
    body: { signal: 'start' },
  });
  r.check(
    'Admin POST /power succeeds via root-admin Client API key',
    adminPowerRes.status === 200 && adminPowerRes.data?.ok === true,
    `status=${adminPowerRes.status} error=${adminPowerRes.data?.error}`
  );

  const stopRes = await apiRequest(apiBase, `/api/servers/${serverId}/power`, {
    method: 'POST',
    token: memberToken,
    body: { signal: 'stop' },
  });
  r.check(
    'Member POST /power stop succeeds via Client API key',
    stopRes.status === 200 && stopRes.data?.ok === true,
    `status=${stopRes.status} error=${stopRes.data?.error}`
  );

  const writeRes = await apiRequest(apiBase, `/api/servers/${serverId}/files/write`, {
    method: 'POST',
    token: memberToken,
    body: { file: '/qa-check.txt', content: 'petrodash-qa-content' },
  });
  const listRes = await apiRequest(apiBase, `/api/servers/${serverId}/files/list?directory=%2F`, {
    token: memberToken,
  });
  const readRes = await apiRequest(apiBase, `/api/servers/${serverId}/files/contents?file=%2Fqa-check.txt`, {
    token: memberToken,
  });
  const renameRes = await apiRequest(apiBase, `/api/servers/${serverId}/files/rename`, {
    method: 'PUT',
    token: memberToken,
    body: { root: '/', files: [{ from: 'qa-check.txt', to: 'qa-renamed.txt' }] },
  });
  const rmFileRes = await apiRequest(apiBase, `/api/servers/${serverId}/files/delete`, {
    method: 'POST',
    token: memberToken,
    body: { root: '/', files: ['qa-renamed.txt'] },
  });
  r.check(
    'File manager write/list/read/rename/delete lifecycle succeeds',
    writeRes.status === 200 &&
      listRes.status === 200 &&
      readRes.status === 200 &&
      String(readRes.data?.content || '').includes('petrodash-qa-content') &&
      renameRes.status === 200 &&
      rmFileRes.status === 200,
    `write=${writeRes.status} list=${listRes.status} read=${readRes.status} rename=${renameRes.status} del=${rmFileRes.status}`
  );

  const badSubuser = await apiRequest(apiBase, `/api/servers/${serverId}/users`, {
    method: 'POST',
    token: memberToken,
    body: { email: 'nonexistent_qa_user_999999@test.local', permissions: ['control.console'] },
  });
  r.check(
    'Subuser add rejects unknown user honestly (400/404)',
    badSubuser.status === 400 || badSubuser.status === 404,
    `status=${badSubuser.status} error=${badSubuser.data?.error}`
  );

  const ticketNoiseRes = await apiRequest(apiBase, '/api/admin/logs?page=1&pageSize=20&q=servers.stream.ticket', {
    token: adminToken,
  });
  const noiseItems = (ticketNoiseRes.data?.items || ticketNoiseRes.data?.logs || []).filter(
    (l) => l.action === 'servers.stream.ticket'
  );
  r.check(
    'Audit log does not record servers.stream.ticket noise',
    ticketNoiseRes.status === 200 && noiseItems.length === 0,
    `status=${ticketNoiseRes.status} count=${noiseItems.length}`
  );
}
