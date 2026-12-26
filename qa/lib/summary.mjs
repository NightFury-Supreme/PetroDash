import fs from 'node:fs';
import path from 'node:path';

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function formatTable(suites) {
  const lines = [
    '## PetroDash Full Zero-Mock QA Report',
    '',
    '| Suite | Passed | Failed | Skipped | Status |',
    '| --- | ---: | ---: | ---: | --- |',
  ];
  let totalFail = 0;
  for (const s of suites) {
    const status = s.failed > 0 ? 'FAIL' : s.skipped > 0 ? 'PASS (with skips)' : 'PASS';
    totalFail += s.failed;
    lines.push(`| ${s.suite} | ${s.passed} | ${s.failed} | ${s.skipped} | ${status} |`);
  }
  lines.push('');

  const failures = [];
  const skips = [];
  for (const s of suites) {
    for (const r of s.results || []) {
      if (r.status === 'FAIL') failures.push({ suite: s.suite, ...r });
      else if (r.status === 'SKIP') skips.push({ suite: s.suite, ...r });
    }
  }

  if (failures.length > 0) {
    lines.push('### Failed Checks', '', '| Suite | Check | Detail |', '| --- | --- | --- |');
    for (const f of failures) {
      lines.push(`| ${f.suite} | ${f.name.replaceAll('|', '\\|')} | ${(f.detail || '').replaceAll('|', '\\|').replaceAll('\n', ' ')} |`);
    }
    lines.push('');
  } else {
    lines.push('### Failed Checks', '', 'Zero failed checks.', '');
  }

  if (skips.length > 0) {
    lines.push('### Skipped (External Secrets Not Configured)', '', '| Suite | Check | Reason |', '| --- | --- | --- |');
    for (const sk of skips) {
      lines.push(`| ${sk.suite} | ${sk.name.replaceAll('|', '\\|')} | ${(sk.detail || '').replaceAll('|', '\\|')} |`);
    }
    lines.push('');
  }

  return { markdown: lines.join('\n'), totalFail };
}

const reportDir = 'qa/reports';
fs.mkdirSync(reportDir, { recursive: true });
const suites = [];

const installer = readJsonIfExists(path.join(reportDir, 'installer-results.json'));
if (installer) suites.push(installer);

const api = readJsonIfExists(path.join(reportDir, 'api-results.json'));
if (Array.isArray(api?.suites)) suites.push(...api.suites);

const pw = readJsonIfExists(path.join(reportDir, 'playwright-results.json'));
if (pw?.suites) {
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  const results = [];
  const walk = (node) => {
    for (const spec of node.specs || []) {
      for (const test of spec.tests || []) {
        const res = test.results?.[test.results.length - 1];
        const status = test.status === 'expected' ? 'PASS' : test.status === 'skipped' ? 'SKIP' : 'FAIL';
        if (status === 'PASS') passed += 1;
        else if (status === 'FAIL') failed += 1;
        else skipped += 1;
        const errMsg = res?.error?.message || '';
        results.push({ name: spec.title, status, detail: errMsg.slice(0, 260) });
      }
    }
    for (const child of node.suites || []) walk(child);
  };
  for (const s of pw.suites) walk(s);
  suites.push({ suite: 'browser-e2e', passed, failed, skipped, results });
}

const { markdown, totalFail } = formatTable(suites);
fs.writeFileSync(path.join(reportDir, 'summary.md'), markdown, 'utf8');
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`, 'utf8');
}
console.log(markdown);
if (totalFail > 0 && process.argv.includes('--strict')) {
  process.exit(1);
}
