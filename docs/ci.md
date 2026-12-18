# Contoh CI (GitHub Actions)

Belum ada workflow aktif di repo ini karena test butuh backend lokal + kredensial.
Salin contoh di bawah ke `.github/workflows/e2e.yml` bila sudah siap.

Poin penting:
- Repo ini tidak berisi aplikasi target. CI perlu checkout repo app sebagai sibling folder (butuh token/akses repo privat) **atau** tes ke URL staging dengan `E2E_NO_WEBSERVER=1` + `E2E_BASE_URL`.
- `.env` (setting app aktif + metadata laporan) dan `.env.test` (kredensial login) dibuat dari GitHub Variables/Secrets, bukan di-commit.
- Upload `reports/` dan `test-results/` sebagai artifact. Kolom Evidence di PDF berisi path relatif `test-results/<app>/...` dan link `file:///` yang hanya berguna di mesin lokal; di CI pengguna membaca path relatif lalu membuka video dari artifact.
- Jalankan `npx playwright install --with-deps chromium` (Linux).
- Regenerate agent/skill (`npx playwright init-agents --loop=opencode` + `init-skills --loop=agents`) setiap kali versi `@playwright/test` di-upgrade.

```yaml
name: e2e

on:
  workflow_dispatch:
  schedule:
    - cron: '0 1 * * *' # opsional: harian

jobs:
  e2e:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 26
          cache: npm
      - run: npm ci
      - run: npx playwright install --with-deps chromium

      # Opsi A: checkout app + backend sebagai sibling (butuh akses repo)
      # - uses: actions/checkout@v4
      #   with: { repository: org/<app-frontend>, path: ../<folder-app>/<repo-app>, token: ${{ secrets.REPO_TOKEN }} }

      - name: Write env files
        run: |
          cat > .env <<'EOF'
          E2E_APP=${{ vars.E2E_APP }}
          E2E_APP_DIR=${{ vars.E2E_APP_DIR }}
          E2E_DEV_SCRIPT=${{ vars.E2E_DEV_SCRIPT }}
          E2E_PORT=${{ vars.E2E_PORT }}
          E2E_BASE_URL=${{ vars.E2E_BASE_URL }}
          E2E_NO_WEBSERVER=${{ vars.E2E_NO_WEBSERVER }}
          E2E_WEB_SERVER_COMMAND=${{ vars.E2E_WEB_SERVER_COMMAND }}
          E2E_VIDEO=${{ vars.E2E_VIDEO }}
          REPORT_RUN_NAME=${{ vars.REPORT_RUN_NAME }}
          REPORT_PRODUCT=${{ vars.REPORT_PRODUCT }}
          REPORT_TEST_PLAN=${{ vars.REPORT_TEST_PLAN }}
          REPORT_ENVIRONMENT=${{ vars.REPORT_ENVIRONMENT }}
          REPORT_TESTER_NAME=${{ vars.REPORT_TESTER_NAME }}
          EOF
          cat > .env.test <<'EOF'
          USERNAME_LOGIN=${{ secrets.USERNAME_LOGIN }}
          PASSWORD_LOGIN=${{ secrets.PASSWORD_LOGIN }}
          EOF

      - run: npm run test
        env:
          CI: 'true'

      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: e2e-report
          path: |
            reports/
            test-results/
```
