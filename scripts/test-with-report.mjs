import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { loadEnvFiles } from '../config/load-env.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
loadEnvFiles(ROOT, ['.env']);
const app = process.env.E2E_APP?.trim();
if (!app) {
  console.error('E2E_APP belum diisi di .env');
  process.exit(1);
}
const withReport = !process.argv.includes('--no-report');
const formatArg = process.argv.find(a => a.startsWith('--format='));
const config = path.join('config', 'playwright.config.ts');

const isWindows = process.platform === 'win32';
const test = spawnSync('npx', ['playwright', 'test', '-c', config], {
  cwd: ROOT,
  stdio: 'inherit',
  shell: isWindows,
  // E2E_REPORT=off disables video recording + JSON report in config/playwright.config.ts
  env: { ...process.env, E2E_REPORT: withReport ? 'on' : 'off' }
});
// Always generate the report, even when tests fail (failures are the Defects section).
if (withReport) spawnSync('node', ['scripts/generate-report.mjs', ...(formatArg ? [formatArg] : [])], { cwd: ROOT, stdio: 'inherit' });
process.exit(test.status ?? 1);
