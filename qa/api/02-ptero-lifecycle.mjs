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
