import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { loadEnvFiles } from '../../config/load-env.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
loadEnvFiles(ROOT);

// App-specific login flow for br-online (selectors live here).
// Credentials come from .env.test: USERNAME_LOGIN / PASSWORD_LOGIN.
export default async function globalSetup() {
  const username = process.env.USERNAME_LOGIN?.trim();
  const password = process.env.PASSWORD_LOGIN;
  if (!username || !password) {
    console.warn(
      '[global-setup] USERNAME_LOGIN / PASSWORD_LOGIN belum diisi di .env.test; login & storageState dilewati.'
    );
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
    await page.locator('#email').fill(username);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: /sign in|masuk/i }).click();
    await page.waitForURL(url => !url.pathname.startsWith('/login'), { timeout: 30_000 });
    await context.storageState({ path: path.join(authDir, 'user.json') });
    console.log('[global-setup] storageState saved: tests/.auth/user.json');
  } catch {
    throw new Error(
      `[global-setup] Login gagal untuk "${username}". Pastikan backend ` +
        `${process.env.VITE_API_BASE_URL ?? 'http://localhost:3002'} berjalan dan kredensial di .env.test benar.`
    );
  } finally {
    await context.close();
    await browser.close();
  }
}
