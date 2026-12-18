import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';

const fixture = name =>
  JSON.parse(
    readFileSync(
      path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', name),
      'utf8'
    )
  );

test('login with mocked API redirects to factory', async ({ page }) => {
  await page.route('**/login', route =>
    route.request().method() === 'POST'
      ? route.fulfill({ json: fixture('login-success.json') })
      : route.fallback()
  );
  await page.route('**/user-management/user-info', route =>
    route.fulfill({ json: fixture('user-mixing-permission.json') })
  );

  await page.goto('/login');
  await page.getByTestId('username-input').fill('user');
  await page.getByTestId('password-input').fill('user-password');
  await page.getByTestId('login-btn').click();

  await expect(page).toHaveURL(/\/factory/);
});
