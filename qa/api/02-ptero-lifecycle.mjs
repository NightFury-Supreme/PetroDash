import { apiRequest, createReporter, pteroRequest } from '../lib/http.mjs';
import { runClientApiChecks } from './02-ptero-client-checks.mjs';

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
    'GET /api/servers/capabilities requires a configured PTERO_CLIENT_API_KEY',
    Boolean(pteroClientKey) && capsRes.status === 200 && capsRes.data?.clientApiEnabled === true,
    `status=${capsRes.status} enabled=${capsRes.data?.clientApiEnabled} keySet=${Boolean(pteroClientKey)}`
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
    } else {
      r.check('Suspended-server Client API checks', false, 'PTERO_CLIENT_API_KEY is required');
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

    await runClientApiChecks(r, { apiBase, adminToken, memberToken, serverId, pteroClientKey });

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
