import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';

// Adjust the landing URL and assertion for this app.
const AUTH_STATE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'tests', '.auth', 'user.json');
const hasAuthState = existsSync(AUTH_STATE);

test.use(hasAuthState ? { storageState: AUTH_STATE } : {});

test.describe('Seed', () => {
  test('seed: logged-in user lands on the home page', { tag: ['@id:SEED-1', '@priority:low'] }, async ({ page }) => {
    test.skip(
      !hasAuthState,
      'tests/.auth/user.json not found — fill USERNAME_LOGIN / PASSWORD_LOGIN in .env.test and run again.'
    );

    await page.goto('/home');
    await expect(page).toHaveURL(/\/home/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});
