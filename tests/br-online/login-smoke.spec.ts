import { test, expect } from '@playwright/test';

test(
  'BRO-SMOKE-1: login page renders the form',
  { tag: ['@id:BRO-SMOKE-1', '@priority:low', '@role:creator'] },
  async ({ page }) => {
    // No backend needed: 401 on session restore is treated as "no session".
    await page.route('**/auth/refresh', route =>
      route.fulfill({ status: 401, json: { errorStatus: true } })
    );

    await page.goto('/login');

    await expect(page.locator('#email')).toBeVisible();
    await expect(page.locator('#password')).toBeVisible();
    await expect(page.getByRole('button', { name: /sign in|masuk/i })).toBeVisible();
  }
);
