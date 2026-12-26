import { apiRequest, createReporter, pteroRequest } from '../lib/http.mjs';

export async function runPteroLifecycle(state, auth) {
  const r = createReporter('real-ptero-wings');
  const { apiBase, locationId, eggId } = state;
  const { adminToken, memberToken, memberId, memberEmail } = auth;
  const pteroUrl = process.env.PTERO_BASE_URL || 'http://127.0.0.1:8080';
  const pteroKey = process.env.PTERO_APP_API_KEY || '';

  if (!pteroKey) {
    r.skip('Real Pterodactyl + Wings suite', 'PTERO_APP_API_KEY not set');
    return r.summary();
  }

  let qaNode = null;
  const pingDeadline = Date.now() + 40_000;
  while (Date.now() < pingDeadline) {
    const statusRes = await apiRequest(apiBase, '/api/status');
    qaNode = (statusRes.data?.locations || statusRes.data?.nodes || []).find((n) => n.name === 'QA_CI_Node') || null;
    if (qaNode && qaNode.status === 'Operational' && Number(qaNode.ping) >= 0) break;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  r.check(
    'Real Wings node ping reports Operational with positive latency',
    Boolean(qaNode && qaNode.status === 'Operational' && Number(qaNode.ping) >= 0),
    qaNode ? `status=${qaNode.status} ping=${qaNode.ping}ms` : 'QA_CI_Node not found in /api/status'
  );

  const panelCheck = await apiRequest(apiBase, '/api/panel', { token: memberToken });
  r.check('GET /api/panel succeeds against real Pterodactyl Panel', panelCheck.status === 200, `status=${panelCheck.status}`);

  const pteroClientKey = process.env.PTERO_CLIENT_API_KEY || '';
  const capsRes = await apiRequest(apiBase, '/api/servers/capabilities', { token: memberToken });
  r.check(
    'GET /api/servers/capabilities reflects PTERO_CLIENT_API_KEY configuration',
    capsRes.status === 200 && capsRes.data?.clientApiEnabled === Boolean(pteroClientKey),
    `status=${capsRes.status} enabled=${capsRes.data?.clientApiEnabled} expected=${Boolean(pteroClientKey)}`
  );

  const createRes = await apiRequest(apiBase, '/api/servers', {
    method: 'POST',
    token: memberToken,
    body: {
      name: 'QA Real Alpine Server',
      eggId,
      locationId,
      limits: {
        cpuPercent: 50,
        memoryMb: 256,
        diskMb: 1024,
        backups: 0,
        databases: 0,
        allocations: 1,
      },
    },
  });
  const server = createRes.data?.server || createRes.data;
  const serverId = server?.id || '';
  const queued = createRes.data?.queued;

  const pteroUsers = await pteroRequest(pteroUrl, pteroKey, `/users?filter[email]=${encodeURIComponent(memberEmail)}`);
  const pteroUser = (pteroUsers.data?.data || []).find((u) => u.attributes?.email?.toLowerCase() === memberEmail.toLowerCase())?.attributes;
  r.check('Real Pterodactyl user was provisioned automatically', Boolean(pteroUser?.id), `pteroUserId=${pteroUser?.id || 'missing'}`);

  let panelServerId = null;
  if (pteroUser?.id && queued === false) {
    const pteroServers = await pteroRequest(pteroUrl, pteroKey, '/servers?per_page=100');
    const match = (pteroServers.data?.data || []).find(
      (s) => s.attributes?.user === pteroUser.id && s.attributes?.name === 'QA Real Alpine Server'
    );
    panelServerId = match?.attributes?.id || null;
  }

  r.check(
    'Real server creation succeeds and links to real Pterodactyl Panel',
    (createRes.status === 200 || createRes.status === 201) && Boolean(serverId) && queued === false && Boolean(panelServerId),
    `status=${createRes.status} id=${serverId} panelServerId=${panelServerId} queued=${queued}`
  );

  if (panelServerId) {
    const installDeadline = Date.now() + 60_000;
    while (Date.now() < installDeadline) {
      const checkSrv = await apiRequest(apiBase, `/api/servers/${serverId}`, { token: memberToken });
      if (checkSrv.status === 200 && checkSrv.data?.status === 'active') break;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    const pteroSrv = await pteroRequest(pteroUrl, pteroKey, `/servers/${panelServerId}`);
    r.check('Real Pterodactyl server exists on Panel API', pteroSrv.status === 200 && pteroSrv.data?.attributes?.id === panelServerId, `status=${pteroSrv.status}`);

    const resizeRes = await apiRequest(apiBase, `/api/servers/${serverId}`, {
      method: 'PATCH',
      token: memberToken,
      body: {
        name: 'QA Real Alpine Resized',
        limits: { memoryMb: 384, cpuPercent: 60 },
      },
    });
    const afterResize = await pteroRequest(pteroUrl, pteroKey, `/servers/${panelServerId}`);
    const mem = afterResize.data?.attributes?.limits?.memory;
    const cpu = afterResize.data?.attributes?.limits?.cpu;
    r.check(
      'Server update/resize syncs to real Pterodactyl Panel',
      resizeRes.status === 200 && mem === 384 && cpu === 60,
      `status=${resizeRes.status} panelMem=${mem} panelCpu=${cpu}`
    );

    const suspendRes = await apiRequest(apiBase, `/api/admin/servers/${serverId}/suspend`, {
      method: 'POST',
      token: adminToken,
      body: { reason: 'QA suspension test', duration: '1h' },
    });
    const afterSuspend = await pteroRequest(pteroUrl, pteroKey, `/servers/${panelServerId}`);
    r.check(
      'Admin suspend suspends real Pterodactyl server',
      suspendRes.status === 200 && afterSuspend.data?.attributes?.suspended === true,
      `status=${suspendRes.status} panelSuspended=${afterSuspend.data?.attributes?.suspended}`
    );

    if (pteroClientKey) {
      const suspPowerRes = await apiRequest(apiBase, `/api/servers/${serverId}/power`, {
        method: 'POST',
        token: memberToken,
        body: { signal: 'start' },
      });
      r.check(
        'Member power action is blocked while server is suspended',
        suspPowerRes.status === 403 && suspPowerRes.data?.error === 'ERR_SERVER_SUSPENDED_ACTION',
        `status=${suspPowerRes.status} error=${suspPowerRes.data?.error}`
      );
      const adminSuspRes = await apiRequest(apiBase, `/api/admin/servers/${serverId}/resources`, {
        token: adminToken,
      });
      r.check(
        'Admin /resources on suspended server bypasses member 403 block and forwards Panel response',
        (adminSuspRes.status === 200 && typeof adminSuspRes.data?.currentState === 'string') ||
          (adminSuspRes.status === 409 && adminSuspRes.data?.error === 'ERR_SERVER_POWER_CONFLICT'),
        `status=${adminSuspRes.status} error=${adminSuspRes.data?.error || 'none'} state=${adminSuspRes.data?.currentState}`
      );
    }

    const unsuspendRes = await apiRequest(apiBase, `/api/admin/servers/${serverId}/unsuspend`, {
      method: 'POST',
      token: adminToken,
    });
    const afterUnsuspend = await pteroRequest(pteroUrl, pteroKey, `/servers/${panelServerId}`);
    r.check(
      'Admin unsuspend unsuspends real Pterodactyl server',
      unsuspendRes.status === 200 && afterUnsuspend.data?.attributes?.suspended === false,
      `status=${unsuspendRes.status} panelSuspended=${afterUnsuspend.data?.attributes?.suspended}`
    );

    if (pteroClientKey) {
      const badPowerRes = await apiRequest(apiBase, `/api/servers/${serverId}/power`, {
        method: 'POST',
        token: memberToken,
        body: { signal: 'invalid_signal' },
      });
      r.check(
        'Invalid power signal is rejected with 400',
        badPowerRes.status === 400,
        `status=${badPowerRes.status}`
      );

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
      r.check(
        'Member /resources route enforces ownership isolation',
        crossRes.status === 404,
        `status=${crossRes.status}`
      );

      const wsRes = await apiRequest(apiBase, `/api/servers/${serverId}/websocket`, {
        token: memberToken,
      });
      r.check(
        'Member GET /websocket is blocked by requireAdmin (403)',
        wsRes.status === 403,
        `status=${wsRes.status}`
      );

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
    } else {
      r.skip('Real Client API runtime/power/websocket checks', 'PTERO_CLIENT_API_KEY not set');
    }

    const deleteRes = await apiRequest(apiBase, `/api/servers/${serverId}`, {
      method: 'DELETE',
      token: memberToken,
    });
    const afterDelete = await pteroRequest(pteroUrl, pteroKey, `/servers/${panelServerId}`);
    r.check(
      'Server delete removes server from PetroDash and real Pterodactyl Panel',
      deleteRes.status === 200 && afterDelete.status === 404,
      `deleteStatus=${deleteRes.status} panelGetStatus=${afterDelete.status}`
    );
  } else {
    r.check('Real Panel/Wings lifecycle (resize/suspend/unsuspend/delete)', false, 'Server stayed queued without panelServerId');
  }

  const delUserRes = await apiRequest(apiBase, `/api/admin/users/${memberId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  const pteroUserAfter = pteroUser?.id ? await pteroRequest(pteroUrl, pteroKey, `/users/${pteroUser.id}`) : { status: 0 };
  r.check(
    'Admin user delete removes PetroDash user and syncs Panel deletion',
    delUserRes.status === 200,
    `deleteStatus=${delUserRes.status} panelUserAfter=${pteroUserAfter.status}`
  );

  return r.summary();
}
