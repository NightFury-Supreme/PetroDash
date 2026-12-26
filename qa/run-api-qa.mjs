import fs from 'node:fs';
import { runAuthRbacAndRateLimit } from './api/01-auth-rbac-and-ratelimit.mjs';
import { runPteroLifecycle } from './api/02-ptero-lifecycle.mjs';
import { runFeaturesAndHardening } from './api/03-features-and-hardening.mjs';
import { clearRedisRateLimits } from './lib/http.mjs';

const state = JSON.parse(fs.readFileSync('qa/reports/qa-state.json', 'utf8'));
const suites = [];

const authResult = await runAuthRbacAndRateLimit(state);
suites.push(authResult.report);

const pteroReport = await runPteroLifecycle(state, authResult);
suites.push(pteroReport);

const featuresReport = await runFeaturesAndHardening(state, authResult);
suites.push(featuresReport);

await clearRedisRateLimits();

const totals = suites.reduce(
  (acc, s) => ({
    passed: acc.passed + s.passed,
    failed: acc.failed + s.failed,
    skipped: acc.skipped + s.skipped,
  }),
  { passed: 0, failed: 0, skipped: 0 }
);

fs.writeFileSync('qa/reports/api-results.json', JSON.stringify({ ...totals, suites }, null, 2), 'utf8');
console.log(`API QA Complete: passed=${totals.passed} failed=${totals.failed} skipped=${totals.skipped}`);
if (totals.failed > 0) {
  process.exit(1);
}
