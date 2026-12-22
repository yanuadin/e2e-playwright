# AGENTS.md — e2e-playwright

Central Playwright E2E workspace. One config (`config/playwright.config.ts`); the **active target app** is selected entirely from `.env`. Tests live here; app repos are only targets.

## Active app & commands

| What | Where |
|---|---|
| Active app | `.env` → `E2E_APP` (id), `E2E_APP_DIR`, `E2E_DEV_SCRIPT`, `E2E_PORT`, `E2E_BASE_URL`, `E2E_NO_WEBSERVER`, `E2E_WEB_SERVER_COMMAND`, `E2E_VIDEO` |
| Report metadata | `.env` → `REPORT_TITLE`, `REPORT_RUN_ID`, `REPORT_RUN_NAME`, `REPORT_PRODUCT`, `REPORT_TEST_PLAN`, `REPORT_TEST_TYPE`, `REPORT_ENVIRONMENT`, `REPORT_BUILD_VERSION`, `REPORT_PLANNED_START`, `REPORT_DUE_DATE`, `REPORT_PRODUCT_MANAGER`, `REPORT_DEFAULT_PRIORITY`, `REPORT_DEFAULT_SEVERITY`, `REPORT_CREATOR_EMAIL`, `REPORT_TESTER_NAME`, `REPORT_TESTER_EMAIL`, `REPORT_ASSIGNEE`, `REPORT_FORMAT` (`pdf` \| `md` \| `both`, default `pdf`) |
| Login credentials | `.env.test` → `USERNAME_LOGIN`, `PASSWORD_LOGIN` (gitignored) |
| Test dir / output | `tests/<E2E_APP>/`, `test-results/<E2E_APP>/`, `reports/<E2E_APP>/results.json` + `reports/<E2E_APP>/report.pdf` or `reports/<E2E_APP>/report.md` |

| Command | Result |
|---|---|
| `npm run test` | Test + video + JSON reporter + `reports/<app>/report.pdf` (or set `REPORT_FORMAT`) |
| `npm run test -- --format=md` | Same as above, but output `reports/<app>/report.md` (PDF skipped) |
| `npm run test:only` | Test only (`E2E_REPORT=off` → no video, no report) |
| `npm run report` | Regenerate PDF from `reports/<app>/results.json` (`-- --format=md\|both` supported) |

Switching app = edit `.env` (and `.env.test` credentials), then run again. Only one app runs at a time; no two dev servers are started together. If OpenCode was already open, restart it after changing `.env` so the MCP server reloads the config.

## Pre-run confirmation gate (mandatory)

Once the test specs are generated, **stop and ask the user** for confirmation before executing them, including which output they want, and wait for the answer:
- **Test + PDF report** (records video as Evidence) → `npm run test -- --format=pdf` (or `REPORT_FORMAT=pdf`)
- **Test + Markdown report** (records video as Evidence) → `npm run test -- --format=md` (or `REPORT_FORMAT=md`)
- **Both** → `npm run test -- --format=both`
- **Test only, no report, no video** (quick verification) → `npm run test:only`

Never assume; do not run `test` or `test:only` until the user answers.

## Conventions

- Test plans: `specs/<flow>.md`. Generated tests: `tests/<app>/<flow>/*.spec.ts`.
- Seed test: `tests/<app>/seed.spec.ts` (plans must reference it as `**Seed:**`).
- Auth: `tests/<app>/global-setup.ts` (auto-detected by the config) logs in once with `USERNAME_LOGIN`/`PASSWORD_LOGIN` and saves `tests/.auth/user.json` (gitignored). Seed/other tests reuse it via `storageState`.
- Credentials are read from `.env.test` only — never hardcode or write real secrets into source/plans/specs.
- Adding another app: run `npm run new-app <app>` (copies `templates/app/` → `tests/<app>/`), then follow `docs/adding-an-app.md`.

## Playwright Test Agents

Subagents come from `opencode.json`: `playwright-test-planner`, `playwright-test-generator`, `playwright-test-healer` (MCP `playwright-test`, `npx playwright run-test-mcp-server -c config/playwright.config.ts --headless`).

Workflow gates (do not skip):
1. **Planner** → `specs/<flow>.md`; then STOP and show the plan summary, wait for user approval.
2. Optional interactive review: main agent explores the UI with the generic `playwright` MCP following the plan (read-only evidence; never use it as test evidence).
3. **Generator** → only approved plan sections, into `tests/<app>/<flow>/`.
4. **Run** → ask the user (confirm before execution): PDF report, Markdown report, or test-only (see gate above), then run `npm run test -- --format=pdf|md` or `npm run test:only`; report results as-is (see Failure reporting gate), then STOP.
5. **Healer** only for locator/timing failures, and only after the user approves the proposed fix. If an app bug is suspected, STOP, report evidence from trace/snapshot, do not change assertions, and never use `test.fixme()` / `test.skip()` to hide failures without user approval.

## Failure reporting gate (mandatory)

When a test run has failures, **do not fix anything** (tests, helpers, config, assertions, test data) before the user approves. Report as-is first, then STOP and wait. The report must contain:
1. **Raw result** — pass/fail counts, each failed test name/ID, the actual error message + file:line, and attachment paths (video / `error-context.md` / report file).
2. **Summary per failure** — suspected cause, classified as: **test issue** (locator/timing/test data) or **suspected app bug** (with trace/snapshot evidence). State which asserts verify app behavior.
3. **Proposed solution per failure** — the exact change you would make, or a bug report for suspected app bugs (steps, expected vs actual, evidence).

The user decides whether to fix a test, file a bug, or leave it failing — failures may reveal real bugs. Only apply fixes after the user explicitly approves them, then re-run and report again.

## Quality rules

- Locators: prefer `getByRole`, `getByLabel`, `getByTestId`; avoid brittle CSS/XPath or `nth-child` chains.
- Assertions: web-first `expect(locator)` auto-retrying. **No `waitForTimeout`.**
- Each test is independent; never rely on another test's order, storage, or data.
- Test data must be created via fixture/API and cleaned up after the test.
- One test file per flow; keep the app repo's `AGENTS.md` untouched (only the pointer to this repo).
- Environment: **local or staging only — never production.**
- Do not commit unless the user explicitly asks.

## Report metadata conventions (required on generated tests)

The report (PDF or Markdown, `scripts/generate-report.mjs`) derives metrics from the Playwright JSON reporter + tags/annotations:

| Field | Source |
|---|---|
| Test ID | tag `@id:BRO-123` or title prefix `BRO-123: ` |
| Priority | tag `@priority:high\|medium\|low` (default from `REPORT_DEFAULT_PRIORITY` / `medium`) |
| Severity (defects) | tag `@severity:major\|minor\|normal` (default from `REPORT_DEFAULT_SEVERITY` / `normal`) |
| Role | tag `@role:<role>` (optional, free text) |
| Skip reason | auto-captured from `test.skip(condition, reason)` (annotation type `skip`), or explicit `{ type: 'skipReason', description: '...' }` |
| Defect title | annotation `{ type: 'defect', description: '...' }` |

Evidence column = recorded video path under `test-results/<app>/<test-folder>/video.webm` (`E2E_VIDEO=true`, 1280×720).
