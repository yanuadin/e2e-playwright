import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type PlaywrightTestConfig } from '@playwright/test';
import { loadEnvFiles } from './load-env.mjs';

// Resolve the repo root from this file's location (config/ -> ..), independent of cwd.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
loadEnvFiles(ROOT);

const required = (name: string) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`[playwright.config] Missing required env ${name} in .env`);
  return value;
};

const app = required('E2E_APP');
const port = Number(process.env.E2E_PORT ?? 0);
const baseURL = process.env.E2E_BASE_URL?.trim() || (port ? `http://localhost:${port}` : required('E2E_BASE_URL'));
const appDir = process.env.E2E_APP_DIR?.trim();
const devScript = process.env.E2E_DEV_SCRIPT?.trim();
const noWebServer = process.env.E2E_NO_WEBSERVER === '1';
const webServerCommand = process.env.E2E_WEB_SERVER_COMMAND?.trim();
const videoEnabled = (process.env.E2E_VIDEO ?? 'true').toLowerCase() !== 'false';
// E2E_REPORT=off (npm run test:only) disables video + JSON report.
const reportEnabled = process.env.E2E_REPORT !== 'off';

const testDir = path.join(ROOT, 'tests', app);
const globalSetupFile = path.join(testDir, 'global-setup.ts');
const reporter: PlaywrightTestConfig['reporter'] = reportEnabled
  ? [['list'], ['json', { outputFile: path.join(ROOT, 'reports', app, 'results.json') }]]
  : 'list';

if (!noWebServer && !webServerCommand && !devScript) {
  throw new Error(
    '[playwright.config] E2E_NO_WEBSERVER=0 but E2E_DEV_SCRIPT and E2E_WEB_SERVER_COMMAND are both empty in .env.'
  );
}

const webServer = noWebServer
  ? undefined
  : {
      command: webServerCommand || `npm run ${devScript} -- --port ${port}`,
      cwd: appDir ? path.resolve(ROOT, '..', appDir) : ROOT,
      url: baseURL,
      reuseExistingServer: true,
      timeout: 120_000
    };

export default defineConfig({
  testDir,
  outputDir: path.join(ROOT, 'test-results', app),
  retries: process.env.CI ? 1 : 0,
  reporter,
  globalSetup: existsSync(globalSetupFile) ? globalSetupFile : undefined,
  use: {
    baseURL,
    trace: 'on-first-retry',
    video: videoEnabled && reportEnabled ? { mode: 'on', size: { width: 1280, height: 720 } } : undefined
  },
  webServer
});
