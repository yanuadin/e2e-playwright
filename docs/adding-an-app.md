# Menambah / mengganti app target

Satu config (`config/playwright.config.ts`) membaca **semua** setting dari `.env`. Untuk menambah app baru, tidak perlu membuat config baru — cukup generate folder test dengan `npm run new-app <app>`, (opsional) sesuaikan global setup login, lalu isi `.env` untuk app tersebut.

Template siap copy: `templates/app/` (`seed.spec.ts.tpl`, `global-setup.ts.tpl`, berakhiran `.tpl` supaya tidak dibaca TypeScript).

## Langkah

1. **Siapkan target.** Pilih salah satu:
   - **Dev server lokal**: clone repo app sebagai sibling folder (`..\<folder-app>`), `node_modules` terpasang, ada npm script dev.
   - **URL eksternal (staging/CI)**: tidak perlu clone app; set `E2E_NO_WEBSERVER=1` dan `E2E_BASE_URL=https://staging...`.

2. **Buat folder `tests/<app>/`** — jalankan `npm run new-app <app>` (menyalin `templates/app/` → `tests/<app>/`), atau copy manual:
   - `seed.spec.ts` — dari `templates/app/seed.spec.ts.tpl`, sesuaikan URL/assertion halaman awal.
   - `global-setup.ts` (opsional, hanya jika app butuh login) — dari `templates/app/global-setup.ts.tpl`, sesuaikan selector login. File ini otomatis dideteksi config (`tests/<E2E_APP>/global-setup.ts`) dan menyimpan `tests/.auth/user.json`.
   - Test lain menyusul dari generator agent.

3. **Isi `.env`** untuk app aktif:
   ```dotenv
   E2E_APP=<app-id>
   E2E_APP_DIR=<folder-app>/<repo-app>     # kosongkan bila hanya pakai URL eksternal
   E2E_DEV_SCRIPT=dev                       # atau start, dsb.
   E2E_PORT=3002                            # port dev server, unik per app
   E2E_BASE_URL=http://localhost:3002
   E2E_NO_WEBSERVER=0
   E2E_WEB_SERVER_COMMAND=                  # opsional untuk app non-Vite/non-npm
   E2E_VIDEO=true
   ```
   Lalu sesuaikan blok `REPORT_*` (metadata laporan PDF: runName, product, testPlan, environment, dueDate, tester, dst.) — semuanya opsional, ada fallback.

4. **Isi `.env.test`** bila app butuh login:
   ```dotenv
   USERNAME_LOGIN=...
   PASSWORD_LOGIN=...
   ```
   Ganti app = ganti isi `.env` + `.env.test`, lalu jalankan lagi. Hanya satu app yang aktif/berjalan pada satu waktu.

5. **Jalankan**:
   ```bash
   npm run test:only   # cepat, tanpa video/PDF
   npm run test        # test + video + reports/<app>/report.pdf
   ```

## Catatan

- `E2E_APP` menentukan `tests/<app>/`, `test-results/<app>/`, `reports/<app>/results.json` & `<app>/report.pdf`.
- Konvensi tag laporan (`@id`, `@priority`, `@role`, `@severity`, annotation `skipReason`/`defect`) di `AGENTS.md`.
- Tidak perlu config per app dan tidak perlu mengubah `opencode.json` — MCP `playwright-test` memakai `-c config/playwright.config.ts` yang membaca `.env` yang sama. Restart OpenCode setelah mengganti `.env` bila sesi sedang terbuka.
