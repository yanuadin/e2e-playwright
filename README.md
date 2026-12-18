# e2e-playwright

Workspace E2E testing berbasis **Playwright Test** + **Playwright Test Agents** (planner / generator / healer). Satu config (`config/playwright.config.ts`) untuk semua app; **app target dipilih lewat `.env`**.

Target yang ada di repo saat ini: `br-online` (`tests/br-online/`) dan `fro-mes` (`tests/fro-mes/`).

---

## Setup setelah clone

Prasyarat: Node.js >= 20.12 (dipakai Node 26), akses ke repo app target (atau URL staging), dan backend app yang diuji.

```bash
npm ci
npx playwright install chromium
cp .env.example .env                # blok E2E_* + REPORT_* untuk app aktif
cp .env.test.example .env.test      # USERNAME_LOGIN / PASSWORD_LOGIN
```

- `.env` dan `.env.test` **gitignored** — jangan commit.
- Rekam video butuh Chromium; PDF dirender lewat Chromium yang sama.
- OpenCode: MCP `playwright-test` + subagent planner/generator/healer ada di `opencode.json`; skill project `playwright-e2e-workflow` terbaca bila OpenCode dibuka dari folder ini. Setiap upgrade `@playwright/test`: regenerate agents/skills (`npx playwright init-agents --loop=opencode -c config/playwright.config.ts`, `npx playwright init-skills --loop=agents` lalu copy ke `~/.config/opencode/skills/`).

---

## Ganti app target

Cukup ubah `.env` (dan `.env.test` kalau app butuh login), lalu jalankan lagi. Tidak perlu file config baru dan tidak ada dua service yang dijalankan bersamaan.

```dotenv
# .env
E2E_APP=br-online                            # id -> tests/<app>/, test-results/<app>/, reports/<app>/
E2E_APP_DIR=br-online/br-online-frontend-ts  # folder relatif terhadap sibling root (..\)
E2E_DEV_SCRIPT=dev                           # npm script dev server (dev | start | ...)
E2E_PORT=3000
E2E_BASE_URL=http://localhost:3000
E2E_NO_WEBSERVER=0                           # 1 = jangan start dev server, tes ke E2E_BASE_URL
E2E_WEB_SERVER_COMMAND=                      # opsional untuk app non-Vite / non-npm-script
E2E_VIDEO=true                               # false = tanpa rekaman video walau mode report

# Metadata laporan PDF (semua opsional, ada fallback)
REPORT_TITLE=Test Run Report
REPORT_RUN_ID=
REPORT_RUN_NAME=
REPORT_PRODUCT=
REPORT_TEST_PLAN=
REPORT_TEST_TYPE=Functional
REPORT_ENVIRONMENT=Local
REPORT_BUILD_VERSION=-
REPORT_PLANNED_START=
REPORT_DUE_DATE=
REPORT_PRODUCT_MANAGER=
REPORT_DEFAULT_PRIORITY=medium
REPORT_DEFAULT_SEVERITY=normal
REPORT_CREATOR_EMAIL=
REPORT_TESTER_NAME=
REPORT_TESTER_EMAIL=
REPORT_ASSIGNEE=
```

```dotenv
# .env.test
USERNAME_LOGIN=
PASSWORD_LOGIN=
```

- Jika backend app butuh URL lain, set di env app tersebut (mis. `VITE_API_BASE_URL`); untuk br-online backend default di `http://localhost:3002`.
- Kalau OpenCode sedang terbuka saat `.env` diganti, restart OpenCode agar MCP memuat config baru.

---

## Struktur folder

```
e2e-playwright/
├─ AGENTS.md                  # aturan wajib agent (kualitas, gate, konvensi tag laporan)
├─ opencode.json              # MCP playwright-test + subagent planner/generator/healer
├─ .opencode/
│  ├─ prompts/                # prompt agent hasil init-agents
│  └─ skills/playwright-e2e-workflow/SKILL.md   # alur kerja: plan → generate → test → heal → report
├─ config/
│  └─ playwright.config.ts    # SATU config; semua setting dari .env
├─ tests/
│  ├─ br-online/              # global-setup.ts, seed.spec.ts, login-smoke.spec.ts
│  ├─ fro-mes/                # smoke test JS + fixtures
│  ├─ .auth/                  # storageState hasil login (gitignored, tests/.auth/user.json)
│  └─ example-output.pdf      # contoh format PDF laporan (lokal saja, TIDAK di-commit; ada PII internal)
├─ specs/                     # test plan Markdown hasil planner
├─ scripts/
│  ├─ test-with-report.mjs    # wrapper test + generate PDF (kecuali --no-report)
│  └─ generate-report.mjs     # JSON reporter + video → HTML → PDF A4 landscape
├─ templates/app/             # template seed spec & global-setup untuk app baru
├─ docs/                      # adding-an-app.md, ci.md
├─ reports/<app>/            # output JSON + PDF (gitignored)
├─ test-results/<app>/        # video.webm & artefak Playwright (gitignored)
└─ .gitattributes, .editorconfig
```

---

## Cara kerja

### 1. Dua jenis MCP (OpenCode)

| MCP | Sumber | Dipakai untuk |
|---|---|---|
| `playwright` (generik, global `~/.config/opencode/opencode.jsonc`) | `@playwright/mcp` | main agent eksplorasi UI interaktif (navigate, snapshot, screenshot) — bukan bukti hasil test |
| `playwright-test` (project, `opencode.json`) | `npx playwright run-test-mcp-server -c config/playwright.config.ts --headless` | subagent `playwright-test-planner` / `-generator` / `-healer` (plan, generate, `test_run`, `test_debug`) |

Skill global: `playwright-cli`, `playwright-component-testing`, `playwright-trace`. Skill project: `playwright-e2e-workflow`.

### 2. Alur kerja agent (lihat skill `playwright-e2e-workflow` & `AGENTS.md`)

```
requirement
  → planner  : tulis specs/<alur>.md             → STOP, tampilkan ringkasan, minta approval
  → (opsional) main agent eksplorasi UI dengan MCP `playwright` mengacu ke spec
  → generator: tulis tests/<app>/<alur>/*.spec.ts (hanya bagian plan yang disetujui)
  → KONFIRMASI USER: mau PDF (video direkam) atau test saja?
        ├─ ya  → npm run test       (test + video + reports/<app>/report.pdf)
        └─ no  → npm run test:only  (test saja; video & JSON report off)
  → healer   : hanya untuk kegagalan locator/timing
        └─ dugaan bug aplikasi → STOP, laporkan bukti trace, jangan ubah assertion / test.fixme
```

### 3. Command

| Command | Hasil |
|---|---|
| `npm run test` | Test app aktif + video + JSON reporter + `reports/<app>/report.pdf` |
| `npm run test:only` | Test app aktif saja (`E2E_REPORT=off` → tanpa video, tanpa PDF) |
| `npm run report` | Generate ulang PDF dari `reports/<app>/results.json` |

Dev server app aktif di-start otomatis lewat `webServer` (`reuseExistingServer: true`), dimatikan setelah run. Bila `E2E_NO_WEBSERVER=1`, dev server tidak di-start dan test langsung menembak `E2E_BASE_URL`.

### 4. Auth & `.env.test`

- `tests/<app>/global-setup.ts` (auto-detect; ada untuk br-online) membaca `USERNAME_LOGIN` / `PASSWORD_LOGIN` dari `.env.test`, login sekali, lalu simpan `tests/.auth/user.json` (cookies + localStorage). Kredensial kosong → warning, login dilewati.
- `tests/br-online/seed.spec.ts` memakai `tests/.auth/user.json` → buka `/home`, assert URL + heading; skipped bila state belum ada.
- br-online: `POST /auth/login` → cookie httpOnly refresh token; access token di sessionStorage dipulihkan via `/auth/refresh` saat boot. Backend lokal harus jalan di `http://localhost:3002`.

### 5. Laporan PDF (`reports/<app>/report.pdf`)

- Sumber: `reports/<app>/results.json` + attachment `video` (`test-results/<app>/<folder-test>/video.webm`).
- Format meniru `tests/example-output.pdf` (lokal, tidak di-commit): A4 landscape, metadata 2 kolom, KPI (Passing/Failure Rate, Completion, Schedule, Effectiveness, Execution time, Defects), Results bar, **Test case execution** (kolom **Evidence = path video**, klik `file:///...`), **Defects** (test failed), **Blocked & skipped** (test skipped), **Time per test case**, **Tester statistics**, footer "Generated on … / Page X".
- Metadata laporan diambil dari env `REPORT_*` di `.env`; **semua opsional** (kosong → fallback):

| Env var | Dipakai untuk | Fallback bila kosong |
|---|---|---|
| `REPORT_TITLE` | Judul PDF | `Test Run Report` |
| `REPORT_RUN_ID` | ID run | `RUN-<timestamp>` (otomatis) |
| `REPORT_RUN_NAME` | Nama run | id app (`E2E_APP`) |
| `REPORT_PRODUCT` | Nama produk | kosong |
| `REPORT_TEST_PLAN` | Nama test plan | kosong |
| `REPORT_TEST_TYPE` | Tipe test | `Functional` |
| `REPORT_ENVIRONMENT` | Environment | `Local` |
| `REPORT_BUILD_VERSION` | Versi build | `-` |
| `REPORT_PLANNED_START` | Planned start | waktu mulai run |
| `REPORT_DUE_DATE` | Due date | `-` (schedule `-`) |
| `REPORT_PRODUCT_MANAGER` | Product manager | `-` |
| `REPORT_DEFAULT_PRIORITY` | Prioritas default | `medium` |
| `REPORT_DEFAULT_SEVERITY` | Severitas defect default | `normal` |
| `REPORT_CREATOR_EMAIL` | Creator | `-` |
| `REPORT_TESTER_NAME` | Nama tester | `-` |
| `REPORT_TESTER_EMAIL` | Email tester | `-` |
| `REPORT_ASSIGNEE` | Assignee | `REPORT_TESTER_NAME` |
- Render PDF via Chromium Playwright (`page.pdf()`), tanpa library tambahan.

### 6. Konvensi tag/annotation test

| Data | Sumber |
|---|---|
| Test ID | tag `@id:BRO-123` atau prefix judul `BRO-123: ...` |
| Priority | tag `@priority:high\|medium\|low` |
| Severity defect | tag `@severity:major\|minor\|normal` |
| Role | tag `@role:<role>` (opsional) |
| Reason skipped | otomatis terbaca dari `test.skip(kondisi, alasan)`, atau annotation eksplisit `{ type: 'skipReason', description: '...' }` |
| Judul defect | annotation `{ type: 'defect', description: '...' }` |

---

## Multi-app

Lihat [`docs/adding-an-app.md`](docs/adding-an-app.md) + template di `templates/app/`. Ringkasnya: buat `tests/<app>/`, (opsional) `global-setup.ts` login, isi `.env`, jalankan. Config tetap satu.

CI GitHub Actions: contoh di [`docs/ci.md`](docs/ci.md).

## Batasan & keamanan

- Hanya local/staging — **jangan pernah production**.
- Jangan commit tanpa diminta; jangan pernah commit `.env`, `.env.test`, `tests/.auth/`, `reports/`, `test-results/`.
- `tests/example-output.pdf` berisi data internal (email/nama/URL) → `.gitignore`, jangan di-push ke repo publik.
- `AGENTS.md` di repo `br-online-frontend-ts` hanya pointer ke repo ini.
- `opencode mcp list` dari folder ini menampilkan server `playwright` (global) + `playwright-test` (project) + MCP global lain.
