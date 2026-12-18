import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { loadEnvFiles } from '../../config/load-env.mjs';

// Template: log in once and save storageState to tests/.auth/user.json.
// Place as tests/<app>/global-setup.ts (auto-detected by config/playwright.config.ts).
// Adjust login selectors / post-login wait for the app.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
loadEnvFiles(ROOT);

export default async function globalSetup() {
  const username = process.env.USERNAME_LOGIN?.trim();
  const password = process.env.PASSWORD_LOGIN;
  if (!username || !password) {
    console.warn('[global-setup] USERNAME_LOGIN / PASSWORD_LOGIN not set in .env.test; skipping login & storageState.');
    return;
  }

  const baseURL =
    process.env.E2E_BASE_URL?.trim() || `http://localhost:${process.env.E2E_PORT ?? 3000}`;
  const authDir = path.join(ROOT, 'tests', '.auth');
  mkdirSync(authDir, { recursive: true });

  const browser = await chromium.launch();
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  try {
    await page.goto('/login');
    await page.getByLabel(/email|username/i).fill(username);
    await page.getByLabel(/password/i).fill(password);
    await page.getByRole('button', { name: /sign in|login|masuk/i }).click();
    await page.waitForURL(url => !url.pathname.startsWith('/login'), { timeout: 30_000 });
    await context.storageState({ path: path.join(authDir, 'user.json') });
    console.log('[global-setup] storageState saved: tests/.auth/user.json');
  } finally {
    await context.close();
    await browser.close();
  }
}
