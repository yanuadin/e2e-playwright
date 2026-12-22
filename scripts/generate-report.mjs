// Builds a test-run report from Playwright JSON results, modelled on tests/example-output.pdf.
// Format: REPORT_FORMAT / --format=pdf|md|both (default pdf). Evidence points to the recorded video.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { loadEnvFiles } from '../config/load-env.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
loadEnvFiles(ROOT);
const app = process.argv.slice(2).find(a => !a.startsWith('--')) ?? process.env.E2E_APP?.trim();
if (!app) {
  console.error('[report] E2E_APP belum diisi di .env');
  process.exit(1);
}
const resultsFile = path.join(ROOT, 'reports', app, 'results.json');
const outputFile = path.join(ROOT, 'reports', app, 'report.pdf');
const mdFile = path.join(ROOT, 'reports', app, 'report.md');

const env = (name, fallback = '') => process.env[name]?.trim() || fallback;
const C = {
  reportTitle: env('REPORT_TITLE', 'Test Run Report'),
  runId: env('REPORT_RUN_ID'),
  runName: env('REPORT_RUN_NAME', app),
  product: env('REPORT_PRODUCT'),
  testPlan: env('REPORT_TEST_PLAN'),
  testType: env('REPORT_TEST_TYPE', 'Functional'),
  environment: env('REPORT_ENVIRONMENT', 'Local'),
  buildVersion: env('REPORT_BUILD_VERSION', '-'),
  plannedStart: env('REPORT_PLANNED_START'),
  dueDate: env('REPORT_DUE_DATE'),
  productManager: env('REPORT_PRODUCT_MANAGER'),
  defaultPriority: env('REPORT_DEFAULT_PRIORITY', 'medium'),
  defaultSeverity: env('REPORT_DEFAULT_SEVERITY', 'normal'),
  creator: env('REPORT_CREATOR_EMAIL'),
  testerName: env('REPORT_TESTER_NAME'),
  testerEmail: env('REPORT_TESTER_EMAIL'),
  assignee: env('REPORT_ASSIGNEE') || env('REPORT_TESTER_NAME')
};

const formatArg = process.argv.find(a => a.startsWith('--format='))?.split('=')[1];
const reportFormat = (formatArg ?? env('REPORT_FORMAT', 'pdf')).toLowerCase();
if (!['pdf', 'md', 'both'].includes(reportFormat)) {
  console.error(`[report] Unknown format "${reportFormat}" — use pdf | md | both`);
  process.exit(1);
}
const formats = reportFormat === 'both' ? ['pdf', 'md'] : [reportFormat];

if (!existsSync(resultsFile)) {
  console.error(`[report] Missing ${resultsFile} — run the tests first.`);
  process.exit(1);
}
const raw = JSON.parse(readFileSync(resultsFile, 'utf8'));

// ---------- collect tests from Playwright JSON ----------
const tagValue = (tags, key) => {
  const hit = tags.find(t => t.replace(/^@/, '').toLowerCase().startsWith(`${key}:`));
  return hit ? hit.replace(/^@/, '').split(':').slice(1).join(':') : undefined;
};
const annotationValue = (annotations, type) =>
  annotations.find(a => a.type === type)?.description;
const toRel = p => {
  const abs = path.resolve(ROOT, p);
  const rel = path.relative(ROOT, abs);
  return (rel.startsWith('..') ? p : rel).replace(/\\/g, '/');
};
const mapStatus = (test, last) => {
  if (test.status === 'skipped' || last.status === 'skipped') return 'skipped';
  if (test.status === 'flaky') return 'flaky';
  if (last.status === 'passed' || test.status === 'expected') return 'passed';
  return 'failed';
};

const tests = [];
const walk = suite => {
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests ?? []) {
      const results = t.results ?? [];
      const last = results[results.length - 1] ?? {};
      const annotations = t.annotations ?? [];
      const tags = [...(spec.tags ?? []), ...annotations.filter(a => a.type === 'tag').map(a => a.description ?? '')];
      const titleMatch = spec.title.match(/^([A-Z][A-Z0-9-]*-\d+):\s*/);
      const video = (last.attachments ?? []).find(
        a => a.name === 'video' || (a.contentType ?? '').startsWith('video/')
      );
      const start = last.startTime ? new Date(last.startTime) : null;
      const duration = last.duration ?? 0;
      tests.push({
        id: tagValue(tags, 'id') ?? titleMatch?.[1] ?? `TC-${tests.length + 1}`,
        title: titleMatch ? spec.title.replace(titleMatch[0], '') : spec.title,
        priority: tagValue(tags, 'priority') ?? C.defaultPriority,
        role: tagValue(tags, 'role') ?? '',
        severity: tagValue(tags, 'severity') ?? C.defaultSeverity,
        skipReason: annotationValue(annotations, 'skipReason') ?? annotationValue(annotations, 'skip') ?? '-',
        defectTitle: annotationValue(annotations, 'defect'),
        status: mapStatus(t, last),
        start,
        duration,
        end: start ? new Date(start.getTime() + duration) : null,
        video: video?.path ? toRel(video.path) : '-'
      });
    }
  }
  for (const child of suite.suites ?? []) walk(child);
};
for (const s of raw.suites ?? []) walk(s);

// ---------- derived metrics ----------
const passed = tests.filter(t => t.status === 'passed' || t.status === 'flaky');
const failed = tests.filter(t => t.status === 'failed');
const skipped = tests.filter(t => t.status === 'skipped');
const countable = passed.length + failed.length;
const pct = (n, d) => (d === 0 ? 0 : Math.round((n / d) * 100));
const passingRate = pct(passed.length, countable);
const failureRate = pct(failed.length, countable);
const startTimes = tests.map(t => t.start?.getTime()).filter(Boolean);
const runStart = new Date(raw.stats?.startTime ?? (startTimes.length ? Math.min(...startTimes) : Date.now()));
const activeDurations = tests.filter(t => t.status !== 'skipped').map(t => t.duration).sort((a, b) => a - b);
const totalActiveMs = activeDurations.reduce((a, b) => a + b, 0);
const runEnd = new Date(runStart.getTime() + (raw.stats?.duration ?? totalActiveMs));
const avgMs = activeDurations.length ? totalActiveMs / activeDurations.length : 0;
const medianMs = activeDurations.length ? activeDurations[Math.floor(activeDurations.length / 2)] : 0;
const casesPerHour = avgMs > 0 ? Math.round(3_600_000 / avgMs) : 0;

const plannedStart = C.plannedStart ? new Date(C.plannedStart) : runStart;
const dueDate = C.dueDate ? new Date(C.dueDate) : null;
const schedule = !dueDate ? '-' : runEnd > dueDate ? 'Finished late' : 'On time';

const defects = failed.map((t, i) => ({
  key: `D-${i + 1}`,
  title: t.defectTitle || t.title,
  severity: t.severity,
  status: 'open',
  testCase: `${t.id} - ${t.title}`
}));

const fmtDate = d =>
  d
    ? new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      }).format(d)
    : '-';
const fmtShortDate = d =>
  d ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(d) : '-';
const fmtDur = ms => {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m ${s % 60}s`;
};
const fmtPercent = n => `${Math.round(n)}%`;
const escapeHtml = v =>
  String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const statusClass = s => (s === 'passed' ? 'passed' : s === 'failed' ? 'failed' : s === 'flaky' ? 'flaky' : 'skipped');

const runId = C.runId || `RUN-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12)}`;
const testerName = C.testerName || '-';
const testerEmail = C.testerEmail || '-';
const assignee = C.assignee || testerName;

const evidenceCell = p =>
  p && p !== '-'
    ? `<a class="link" href="file:///${path.resolve(ROOT, p).replace(/\\/g, '/')}">${escapeHtml(p)}</a>`
    : '-';

const evidenceAttr = p => (p && p !== '-' ? escapeHtml(p) : '-');

const rowsExecution = tests
  .map(
    t => `<tr>
      <td class="nowrap">${escapeHtml(t.id)}</td><td>-</td>
      <td class="ellipsis" title="${escapeHtml(t.title)}">${escapeHtml(t.title)}</td>
      <td>${escapeHtml(t.priority)}</td>
      <td><span class="status ${statusClass(t.status)}">${escapeHtml(t.status)}</span></td>
      <td class="evidence" title="${evidenceAttr(t.video)}">${evidenceCell(t.video)}</td>
      <td class="nowrap">${fmtDate(t.start)}</td>
      <td class="nowrap">${fmtDate(t.end)}</td>
      <td class="nowrap">${escapeHtml(assignee)}</td>
    </tr>`
  )
  .join('');

const rowsDefects = defects.length
  ? defects
      .map(
        d => `<tr><td class="nowrap">${escapeHtml(d.key)}</td><td class="ellipsis">${escapeHtml(d.title)}</td>
        <td>${escapeHtml(d.severity)}</td><td><span class="badge red">${escapeHtml(d.status)}</span></td>
        <td class="ellipsis">${escapeHtml(d.testCase)}</td></tr>`
      )
      .join('')
  : '<tr><td colspan="5" class="muted">No defects recorded.</td></tr>';

const rowsSkipped = skipped.length
  ? skipped
      .map(
        t => `<tr><td class="nowrap">${escapeHtml(t.id)}</td><td><span class="badge gray">Skipped</span></td>
        <td>-</td><td>${escapeHtml(t.skipReason)}</td><td>-</td><td class="nowrap">${escapeHtml(testerName)}</td></tr>`
      )
      .join('')
  : '<tr><td colspan="6" class="muted">No skipped test cases.</td></tr>';

const rowsTime = [...tests]
  .sort((a, b) => b.duration - a.duration)
  .map(t => {
    const delta = avgMs > 0 ? Math.round(((t.duration - avgMs) / avgMs) * 100) : 0;
    const label = t.status.charAt(0).toUpperCase() + t.status.slice(1);
    return `<tr><td class="ellipsis" title="${escapeHtml(t.title)}">${escapeHtml(t.id)} - ${escapeHtml(t.title)}</td>
      <td>${escapeHtml(label)}</td><td class="nowrap">${fmtDate(t.start)}</td><td class="nowrap">${fmtDate(t.end)}</td>
      <td class="nowrap">${fmtDur(t.duration)} ${delta >= 0 ? '+' : ''}${delta}%</td>
      <td class="nowrap">${escapeHtml(testerName)}</td></tr>`;
  })
  .join('');

const scheduleRange = dueDate ? `${fmtShortDate(plannedStart)} - ${fmtShortDate(dueDate)}` : '-';
const metaLeft = [
  ['Run', `${runId} - ${C.runName}`],
  ['Product', C.product],
  ['Test type', C.testType],
  ['Build / version', C.buildVersion],
  ['Due date', dueDate ? fmtDate(dueDate) : '-'],
  ['Completed', fmtDate(runEnd)],
  ['Product manager', C.productManager || '-']
];
const metaRight = [
  ['Status', 'completed'],
  ['Test plan', C.testPlan],
  ['Environment', C.environment],
  ['Planned start', fmtDate(plannedStart)],
  ['Started', fmtDate(runStart)],
  ['Creator', C.creator || '-']
];
const metaTable = rows =>
  `<table class="meta">${rows.map(([k, v]) => `<tr><td class="meta-label">${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`).join('')}</table>`;

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(C.reportTitle)} - ${escapeHtml(runId)}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif; color: #1e293b; font-size: 10px; line-height: 1.35; }
  h1 { color: #1b5873; font-size: 20px; font-weight: 700; }
  .subtitle { color: #64748b; font-size: 11px; margin: 2px 0 14px; }
  h2 { color: #1b5873; font-size: 13px; font-weight: 700; margin: 14px 0 6px; break-after: avoid; }
  .desc { color: #64748b; font-size: 9px; margin-bottom: 5px; }
  .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 6px; }
  table.meta { width: 100%; border-collapse: collapse; }
  table.meta td { padding: 1.5px 0; vertical-align: top; font-size: 9.5px; }
  .meta-label { color: #475569; font-weight: 600; width: 105px; }
  .kpi-row { display: grid; gap: 8px; margin-bottom: 8px; }
  .kpi-4 { grid-template-columns: repeat(4, 1fr); }
  .kpi-3 { grid-template-columns: repeat(3, 1fr); }
  .kpi { border: 1px solid #e2e8f0; border-radius: 4px; padding: 8px 10px; }
  .kpi-title { color: #64748b; font-size: 8px; font-weight: 700; text-transform: uppercase; letter-spacing: .5px; margin-bottom: 3px; }
  .kpi-value { font-size: 16px; font-weight: 700; color: #0f172a; margin-bottom: 2px; }
  .kpi-caption { color: #64748b; font-size: 8px; }
  .progress { width: 100%; height: 11px; background: #f1f5f9; border-radius: 2px; display: flex; overflow: hidden; margin-bottom: 6px; }
  .progress .passed { background: #10b981; } .progress .failed { background: #ef4444; } .progress .skipped { background: #94a3b8; }
  .legend { display: flex; gap: 14px; font-size: 9px; color: #334155; }
  .legend i { display: inline-block; width: 9px; height: 9px; margin-right: 4px; vertical-align: -1px; border-radius: 1px; }
  table.data { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 4px; }
  table.data th { background: #0f3b5d; color: #fff; font-weight: 600; text-align: left; padding: 5px 6px; font-size: 8.5px; }
  table.data td { padding: 4px 6px; border-bottom: 1px solid #f1f5f9; font-size: 8.5px; color: #334155; vertical-align: middle; }
  table.data tbody tr:nth-child(even) { background: #f8fafc; }
  table.data thead { display: table-header-group; }
  table.data tr { break-inside: avoid; }
  .nowrap { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .evidence { font-size: 7.5px; word-break: break-all; line-height: 1.25; }
  section.keep { break-inside: avoid; }
  .status { font-weight: 700; } .status.passed { color: #059669; } .status.failed { color: #dc2626; }
  .status.skipped { color: #64748b; } .status.flaky { color: #d97706; }
  .badge { display: inline-block; padding: 1px 6px; border-radius: 999px; font-size: 8px; font-weight: 600; }
  .badge.red { background: #fee2e2; color: #b91c1c; } .badge.gray { background: #f3f4f6; color: #4b5563; }
  .badge.green { background: #d1fae5; color: #047857; }
  .link { color: #2563eb; text-decoration: none; }
  .muted { color: #94a3b8; }
  section { margin-bottom: 4px; }
</style></head><body>
  <h1>${escapeHtml(C.reportTitle)}</h1>
  <div class="subtitle">${escapeHtml(runId)} - ${escapeHtml(C.runName)}</div>
  <div class="meta-grid">${metaTable(metaLeft)}${metaTable(metaRight)}</div>

  <h2>Summary</h2>
  <div class="kpi-row kpi-4">
    <div class="kpi"><div class="kpi-title">Passing Rate</div><div class="kpi-value">${passingRate}%</div><div class="kpi-caption">${passed.length} of ${countable} passed (${skipped.length} skipped not counted)</div></div>
    <div class="kpi"><div class="kpi-title">Failure Rate</div><div class="kpi-value">${failureRate}%</div><div class="kpi-caption">${failed.length} of ${countable} failed (${skipped.length} skipped not counted)</div></div>
    <div class="kpi"><div class="kpi-title">Completion</div><div class="kpi-value">100%</div><div class="kpi-caption">${tests.length} of ${tests.length} test cases executed</div></div>
    <div class="kpi"><div class="kpi-title">Schedule</div><div class="kpi-value">${escapeHtml(schedule)}</div><div class="kpi-caption">${escapeHtml(scheduleRange)}</div></div>
  </div>
  <div class="kpi-row kpi-3">
    <div class="kpi"><div class="kpi-title">Effectiveness (avg per case)</div><div class="kpi-value">${fmtDur(avgMs)}</div><div class="kpi-caption">median ${fmtDur(medianMs)} - ${casesPerHour} cases/hour</div></div>
    <div class="kpi"><div class="kpi-title">Execution time</div><div class="kpi-value">${fmtDur(totalActiveMs)}</div><div class="kpi-caption">Active time, pauses excluded</div></div>
    <div class="kpi"><div class="kpi-title">Defects</div><div class="kpi-value">${defects.length}</div><div class="kpi-caption">${defects.length ? failuresBySeverity(defects) : 'none'}</div></div>
  </div>

  <h2>Results</h2>
  <div class="desc">${tests.length} test cases in this run</div>
  <div class="progress">
    <div class="passed" style="width:${pct(passed.length, tests.length)}%"></div>
    <div class="failed" style="width:${pct(failed.length, tests.length)}%"></div>
    <div class="skipped" style="width:${pct(skipped.length, tests.length)}%"></div>
  </div>
  <div class="legend">
    <span><i style="background:#10b981"></i>Passed: ${passed.length} (${pct(passed.length, tests.length)}%)</span>
    <span><i style="background:#ef4444"></i>Failed: ${failed.length} (${pct(failed.length, tests.length)}%)</span>
    <span><i style="background:#94a3b8"></i>Skipped: ${skipped.length} (${pct(skipped.length, tests.length)}%)</span>
  </div>

  <h2>Test case execution</h2>
  <div class="desc">Evidence is the local recording path (video). Click to open on this machine.</div>
  <table class="data">
    <colgroup><col style="width:7%"><col style="width:4%"><col style="width:20%"><col style="width:6%"><col style="width:7%"><col style="width:27%"><col style="width:10%"><col style="width:10%"><col style="width:8%"></colgroup>
    <thead><tr><th>Test ID</th><th>Task ID</th><th>Title</th><th>Priority</th><th>Status</th><th>Evidence</th><th>Start date</th><th>End date</th><th>Assignee</th></tr></thead>
    <tbody>${rowsExecution || '<tr><td colspan="9" class="muted">No test executed.</td></tr>'}</tbody>
  </table>

  <section class="keep">
  <h2>Defects</h2>
  <table class="data">
    <colgroup><col style="width:6%"><col style="width:34%"><col style="width:8%"><col style="width:8%"><col style="width:44%"></colgroup>
    <thead><tr><th>Key</th><th>Title</th><th>Severity</th><th>Status</th><th>Test case</th></tr></thead>
    <tbody>${rowsDefects}</tbody>
  </table>
  </section>

  <section class="keep">
  <h2>Blocked &amp; skipped</h2>
  <div class="desc">Blocked cases show the scenario in this run that blocks them.</div>
  <table class="data">
    <colgroup><col style="width:10%"><col style="width:10%"><col style="width:12%"><col style="width:34%"><col style="width:15%"><col style="width:19%"></colgroup>
    <thead><tr><th>Test case</th><th>Result</th><th>Blocked by scenario</th><th>Reason</th><th>Evidence</th><th>Tester</th></tr></thead>
    <tbody>${rowsSkipped}</tbody>
  </table>
  </section>

  <h2>Time per test case</h2>
  <div class="desc">Time recorded to finish each executed test case (${tests.length} of ${tests.length} timed). Average ${fmtDur(avgMs)}, median ${fmtDur(medianMs)}.</div>
  <table class="data">
    <colgroup><col style="width:40%"><col style="width:8%"><col style="width:11%"><col style="width:11%"><col style="width:14%"><col style="width:16%"></colgroup>
    <thead><tr><th>Test case</th><th>Result</th><th>Start date</th><th>End date</th><th>Time / duration vs average</th><th>Tester</th></tr></thead>
    <tbody>${rowsTime}</tbody>
  </table>

  <section class="keep">
  <h2>Tester statistics</h2>
  <div class="desc">Execution time per tester against the run schedule. Grouped by assigned tester; execution time excludes pauses.</div>
  <table class="data">
    <colgroup><col style="width:12%"><col style="width:15%"><col style="width:10%"><col style="width:7%"><col style="width:7%"><col style="width:7%"><col style="width:10%"><col style="width:7%"><col style="width:9%"><col style="width:9%"><col style="width:7%"></colgroup>
    <thead><tr><th>Tester</th><th>Email</th><th>Progress</th><th>Passing</th><th>Failure</th><th>Defects</th><th>Execution time</th><th>Avg / case</th><th>Started</th><th>Finished</th><th>Schedule</th></tr></thead>
    <tbody><tr>
      <td class="nowrap">${escapeHtml(testerName)}</td><td class="ellipsis">${escapeHtml(testerEmail)}</td>
      <td>${tests.length}/${tests.length} (100%)</td><td>${passingRate}%</td><td>${failureRate}%</td><td>${defects.length}</td>
      <td class="nowrap">${fmtDur(totalActiveMs)}</td><td>${fmtDur(avgMs)}</td>
      <td class="nowrap">${fmtDate(runStart)}</td><td class="nowrap">${fmtDate(runEnd)}</td><td>${escapeHtml(schedule)}</td>
    </tr></tbody>
  </table>
  </section>
</body></html>`;

function failuresBySeverity(list) {
  const counts = {};
  for (const d of list) counts[d.severity] = (counts[d.severity] ?? 0) + 1;
  return Object.entries(counts)
    .map(([sev, n]) => `${n} ${sev}`)
    .join(', ');
}

mkdirSync(path.dirname(outputFile), { recursive: true });
const generatedAt = fmtDate(new Date());

if (formats.includes('md')) {
  const cell = v => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const table = (head, rows) =>
    [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map(r => `| ${r.map(cell).join(' | ')} |`)].join('\n');
  const md = `# ${C.reportTitle}

${runId} - ${C.runName}

${table(['Field', 'Value'], [...metaLeft, ...metaRight])}

## Summary

${table(
  ['Metric', 'Value', 'Detail'],
  [
    ['Passing Rate', `${passingRate}%`, `${passed.length} of ${countable} passed (${skipped.length} skipped not counted)`],
    ['Failure Rate', `${failureRate}%`, `${failed.length} of ${countable} failed (${skipped.length} skipped not counted)`],
    ['Completion', '100%', `${tests.length} of ${tests.length} test cases executed`],
    ['Schedule', schedule, scheduleRange],
    ['Effectiveness (avg per case)', fmtDur(avgMs), `median ${fmtDur(medianMs)} - ${casesPerHour} cases/hour`],
    ['Execution time', fmtDur(totalActiveMs), 'Active time, pauses excluded'],
    ['Defects', defects.length, defects.length ? failuresBySeverity(defects) : 'none']
  ]
)}

## Results

${tests.length} test cases in this run

- Passed: ${passed.length} (${pct(passed.length, tests.length)}%)
- Failed: ${failed.length} (${pct(failed.length, tests.length)}%)
- Skipped: ${skipped.length} (${pct(skipped.length, tests.length)}%)

## Test case execution

${table(
  ['Test ID', 'Task ID', 'Title', 'Priority', 'Status', 'Evidence', 'Start date', 'End date', 'Assignee'],
  tests.map(t => [t.id, '-', t.title, t.priority, t.status, t.video, fmtDate(t.start), fmtDate(t.end), assignee])
)}

## Defects

${
  defects.length
    ? table(['Key', 'Title', 'Severity', 'Status', 'Test case'], defects.map(d => [d.key, d.title, d.severity, d.status, d.testCase]))
    : 'No defects recorded.'
}

## Blocked & skipped

${
  skipped.length
    ? table(
        ['Test case', 'Result', 'Blocked by scenario', 'Reason', 'Evidence', 'Tester'],
        skipped.map(t => [t.id, 'Skipped', '-', t.skipReason, '-', testerName])
      )
    : 'No skipped test cases.'
}

## Time per test case

Average ${fmtDur(avgMs)}, median ${fmtDur(medianMs)}. Time recorded to finish each executed test case (${tests.length} of ${tests.length} timed).

${table(
  ['Test case', 'Result', 'Start date', 'End date', 'Time / duration vs average', 'Tester'],
  [...tests]
    .sort((a, b) => b.duration - a.duration)
    .map(t => {
      const delta = avgMs > 0 ? Math.round(((t.duration - avgMs) / avgMs) * 100) : 0;
      const label = t.status.charAt(0).toUpperCase() + t.status.slice(1);
      return [`${t.id} - ${t.title}`, label, fmtDate(t.start), fmtDate(t.end), `${fmtDur(t.duration)} ${delta >= 0 ? '+' : ''}${delta}%`, testerName];
    })
)}

## Tester statistics

Execution time per tester against the run schedule. Execution time excludes pauses.

${table(
  ['Tester', 'Email', 'Progress', 'Passing', 'Failure', 'Defects', 'Execution time', 'Avg / case', 'Started', 'Finished', 'Schedule'],
  [[testerName, testerEmail, `${tests.length}/${tests.length} (100%)`, `${passingRate}%`, `${failureRate}%`, defects.length, fmtDur(totalActiveMs), fmtDur(avgMs), fmtDate(runStart), fmtDate(runEnd), schedule]]
)}

Generated on ${generatedAt}
`;
  writeFileSync(mdFile, md);
  console.log(`[report] Markdown generated: ${path.relative(ROOT, mdFile)} (${tests.length} test cases)`);
}

if (formats.includes('pdf')) {
  const footer = `<div style="width:100%;font-size:7px;color:#94a3b8;padding:0 10mm;display:flex;justify-content:space-between;font-family:Segoe UI,Arial,sans-serif;">
  <span>Generated on ${generatedAt}</span><span>Page <span class="pageNumber"></span></span></div>`;

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    await page.pdf({
      path: outputFile,
      format: 'A4',
      landscape: true,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: footer,
      margin: { top: '10mm', bottom: '13mm', left: '10mm', right: '10mm' }
    });
  } finally {
    await browser.close();
  }
  console.log(`[report] PDF generated: ${path.relative(ROOT, outputFile)} (${tests.length} test cases)`);
}
