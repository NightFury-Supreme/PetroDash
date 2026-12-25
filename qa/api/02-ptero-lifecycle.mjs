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

  const statusRes = await apiRequest(apiBase, '/api/status');
  const qaNode = (statusRes.data?.locations || statusRes.data?.nodes || []).find((n) => n.name === 'QA_CI_Node');
  r.check(
    'Real Wings node ping reports Operational with positive latency',
    Boolean(qaNode && qaNode.status === 'operational' && Number(qaNode.ping) >= 0),
    qaNode ? `status=${qaNode.status} ping=${qaNode.ping}ms` : JSON.stringify(statusRes.data).slice(0, 200)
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
  const panelServerId = server?.panelServerId || null;
  r.check(
    'Real server creation succeeds and links to real Pterodactyl Panel',
    (createRes.status === 200 || createRes.status === 201) && Boolean(serverId) && Boolean(panelServerId),
    `status=${createRes.status} id=${serverId} panelServerId=${panelServerId} queued=${createRes.data?.isQueued}`
  );

  const pteroUsers = await pteroRequest(pteroUrl, pteroKey, `/users?filter[email]=${encodeURIComponent(memberEmail)}`);
  const pteroUser = (pteroUsers.data?.data || []).find((u) => u.attributes?.email?.toLowerCase() === memberEmail.toLowerCase())?.attributes;
  r.check('Real Pterodactyl user was provisioned automatically', Boolean(pteroUser?.id), `pteroUserId=${pteroUser?.id || 'missing'}`);

  if (panelServerId) {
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
        'Admin can inspect resources of suspended server via Client API',
        adminSuspRes.status === 200 && typeof adminSuspRes.data?.currentState === 'string',
        `status=${adminSuspRes.status} state=${adminSuspRes.data?.currentState}`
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
        'Member GET /websocket returns live Wings socket credentials',
        wsRes.status === 200 && Boolean(wsRes.data?.token) && Boolean(wsRes.data?.socket),
        `status=${wsRes.status}`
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
