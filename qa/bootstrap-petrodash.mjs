import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { apiRequest, clearRedisRateLimits } from './lib/http.mjs';

const API_BASE = (process.env.QA_API_BASE || 'http://127.0.0.1:4000').replace(/\/$/, '');
const FRONTEND_URL = (process.env.QA_PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, '');
const ADMIN_EMAIL = process.env.QA_ADMIN_EMAIL || 'admin@test.com';
const ADMIN_USERNAME = process.env.QA_ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.QA_ADMIN_PASSWORD || 'QaAdmin!Vault#987';
const PTERO_LOCATION_ID = process.env.PTERO_LOCATION_ID || '1';
const PTERO_NEST_ID = Number(process.env.PTERO_NEST_ID || 1);
const PTERO_EGG_ID = Number(process.env.PTERO_EGG_ID || 1);
const COMPOSE_FILE = process.env.COMPOSE_FILE || 'qa/docker-compose.qa.yml';
const STATE_FILE = 'qa/reports/qa-state.json';

fs.mkdirSync('qa/reports', { recursive: true });

execFileSync(
  'docker',
  [
    'compose', '-f', COMPOSE_FILE, 'exec', '-T',
    '-e', `ADMIN_EMAIL=${ADMIN_EMAIL}`,
    '-e', `ADMIN_USERNAME=${ADMIN_USERNAME}`,
    '-e', `ADMIN_PASSWORD=${ADMIN_PASSWORD}`,
    'backend', 'node', 'src/utils/createAdmin.js',
  ],
  { stdio: 'inherit' }
);

await clearRedisRateLimits();

const loginRes = await apiRequest(API_BASE, '/api/auth/login', {
  method: 'POST',
  body: { emailOrUsername: ADMIN_EMAIL, password: ADMIN_PASSWORD },
});
if (loginRes.status !== 200 || !loginRes.data?.token) {
  throw new Error(`Admin login failed during bootstrap: ${loginRes.status} ${JSON.stringify(loginRes.data)}`);
}
const adminToken = loginRes.data.token;

const emailRes = await apiRequest(API_BASE, '/api/admin/settings/email', {
  method: 'PATCH',
  token: adminToken,
  body: {
    enabled: true,
    host: 'mailpit',
    port: 1025,
    secure: false,
    user: '',
    pass: '',
    fromEmail: 'qa@petrodash.local',
  },
});
if (!emailRes.ok) {
  throw new Error(`Email settings update failed during bootstrap: ${emailRes.status} ${JSON.stringify(emailRes.data)}`);
}

if (process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET) {
  const paypalRes = await apiRequest(API_BASE, '/api/admin/settings/paypal', {
    method: 'PATCH',
    token: adminToken,
    body: {
      enabled: true,
      sandbox: (process.env.PAYPAL_MODE || 'sandbox') !== 'live',
      clientId: process.env.PAYPAL_CLIENT_ID,
      clientSecret: process.env.PAYPAL_CLIENT_SECRET,
      webhookId: process.env.PAYPAL_WEBHOOK_ID || '',
      returnUrl: `${FRONTEND_URL}/plan/success`,
      cancelUrl: `${FRONTEND_URL}/plan/cancel`,
    },
  });
  if (!paypalRes.ok) {
    throw new Error(`PayPal settings update failed during bootstrap: ${paypalRes.status} ${JSON.stringify(paypalRes.data)}`);
  }
}

if (process.env.LINKVERTISE_TOKEN && process.env.LINKVERTISE_URL) {
  const earnRes = await apiRequest(API_BASE, '/api/admin/earn', {
    method: 'PATCH',
    token: adminToken,
    body: {
      linkvertise: {
        enabled: true,
        coins: 20,
        cooldownSeconds: 3600,
        waitSeconds: 10,
        maxClaimsPerDay: 24,
        url: process.env.LINKVERTISE_URL,
        antiBypassToken: process.env.LINKVERTISE_TOKEN,
      },
    },
  });
  if (!earnRes.ok) {
    throw new Error(`Earn settings update failed during bootstrap: ${earnRes.status} ${JSON.stringify(earnRes.data)}`);
  }
}

if (process.env.DISCORD_CLIENT_ID || process.env.GOOGLE_CLIENT_ID) {
  const authRes = await apiRequest(API_BASE, '/api/admin/settings/auth', {
    method: 'PATCH',
    token: adminToken,
    body: {
      emailLogin: true,
      emailVerification: false,
      discord: {
        enabled: Boolean(process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET),
        clientId: process.env.DISCORD_CLIENT_ID || '',
        clientSecret: process.env.DISCORD_CLIENT_SECRET || '',
      },
      google: {
        enabled: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
        clientId: process.env.GOOGLE_CLIENT_ID || '',
        clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
      },
    },
  });
  if (!authRes.ok) {
    throw new Error(`Auth settings update failed during bootstrap: ${authRes.status} ${JSON.stringify(authRes.data)}`);
  }
}

const pngBytes = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);
const form = new FormData();
form.append('icon', new Blob([pngBytes], { type: 'image/png' }), 'qa-icon.png');
const uploadRes = await fetch(`${API_BASE}/api/upload/icon?type=eggs`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${adminToken}` },
  body: form,
});
const uploadRaw = await uploadRes.text();
let uploadData = null;
try {
  uploadData = uploadRaw ? JSON.parse(uploadRaw) : null;
} catch (err) {
  throw new Error(`Icon upload returned non-JSON (${uploadRes.status}): ${err.message} ${uploadRaw.slice(0, 200)}`);
}
if (!uploadRes.ok || !uploadData?.filePath) {
  throw new Error(`Icon upload failed during bootstrap: ${uploadRes.status} ${JSON.stringify(uploadData)}`);
}

const locList = await apiRequest(API_BASE, '/api/admin/locations', { token: adminToken });
const existingLoc = (locList.data?.locations || locList.data || []).find((l) => l.name === 'QA_CI_Node');
let locationId = existingLoc?.id;
if (!locationId) {
  const locRes = await apiRequest(API_BASE, '/api/admin/locations', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'QA_CI_Node',
      flag: uploadData.filePath,
      latencyUrl: 'http://wings:8080',
      serverLimit: 10,
      platform: { platformLocationId: String(PTERO_LOCATION_ID), swapMb: 0, blockIoWeight: 500, cpuPinning: '' },
    },
  });
  if (locRes.status !== 200 && locRes.status !== 201) {
    throw new Error(`Location create failed: ${locRes.status} ${JSON.stringify(locRes.data)}`);
  }
  locationId = locRes.data?.location?.id || locRes.data?.id;
}

const catList = await apiRequest(API_BASE, '/api/admin/eggs/categories', { token: adminToken });
const existingCat = (catList.data?.categories || catList.data || []).find((c) => c.name === 'QA_CI_Cat');
let eggCategoryId = existingCat?.id;
if (!eggCategoryId) {
  const catRes = await apiRequest(API_BASE, '/api/admin/eggs/categories', {
    method: 'POST',
    token: adminToken,
    body: { name: 'QA_CI_Cat' },
  });
  eggCategoryId = catRes.data?.category?.id || catRes.data?.id;
}

const eggList = await apiRequest(API_BASE, '/api/admin/eggs', { token: adminToken });
const existingEgg = (eggList.data?.eggs || eggList.data || []).find((e) => e.name === 'QA_CI_Alpine');
let eggId = existingEgg?.id;
if (!eggId) {
  const eggRes = await apiRequest(API_BASE, '/api/admin/eggs', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'QA_CI_Alpine',
      category: eggCategoryId,
      icon: uploadData.filePath,
      pterodactylEggId: PTERO_EGG_ID,
      pterodactylNestId: PTERO_NEST_ID,
      recommended: true,
      description: 'Real Alpine QA egg connected to live Pterodactyl Wings',
      env: [],
    },
  });
  if (eggRes.status !== 200 && eggRes.status !== 201) {
    throw new Error(`Egg create failed: ${eggRes.status} ${JSON.stringify(eggRes.data)}`);
  }
  eggId = eggRes.data?.egg?.id || eggRes.data?.id;
}

const state = {
  apiBase: String(API_BASE),
  frontendUrl: String(FRONTEND_URL),
  adminEmail: String(ADMIN_EMAIL),
  adminUsername: String(ADMIN_USERNAME),
  adminPassword: String(ADMIN_PASSWORD),
  locationId: typeof locationId === 'string' && /^[a-zA-Z0-9_-]+$/.test(locationId) ? locationId : '',
  eggCategoryId: typeof eggCategoryId === 'string' && /^[a-zA-Z0-9_-]+$/.test(eggCategoryId) ? eggCategoryId : '',
  eggId: typeof eggId === 'string' && /^[a-zA-Z0-9_-]+$/.test(eggId) ? eggId : '',
  iconPath: typeof uploadData.filePath === 'string' && /^\/cdn\/[a-zA-Z0-9_./-]+$/.test(uploadData.filePath) ? uploadData.filePath : '',
  pteroLocationId: String(PTERO_LOCATION_ID),
  pteroNestId: Number(PTERO_NEST_ID),
  pteroEggId: Number(PTERO_EGG_ID),
};

fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
console.log(`PetroDash QA bootstrap complete: location=${locationId} egg=${eggId}`);
