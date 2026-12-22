---
name: Playwright E2E Workflow
description: Use when planning, generating, healing, or exploring E2E tests with Playwright Test Agents (planner/generator/healer), the generic Playwright MCP, and the PDF/Markdown run report. App-agnostic — target app comes from .env.
---

Read `AGENTS.md` first: quality rules, report tag conventions, and commands. Read `.env` to learn the active app (`E2E_APP`), so paths are `tests/<E2E_APP>/`, `test-results/<E2E_APP>/`, `reports/<E2E_APP>/report.pdf` or `report.md`.

## Flow

1. **Plan** — delegate to subagent `playwright-test-planner` (MCP `playwright-test`, config `config/playwright.config.ts`).
   Output: `specs/<flow>.md`, seeded by `tests/<E2E_APP>/seed.spec.ts`.
   **STOP** after the plan and show its scenario summary; wait for the user's approval before generating tests.
2. **Interactive review (only if the user asks)** — main agent uses the generic `playwright` MCP (`browser_navigate`, `browser_click`, `browser_snapshot`, `browser_take_screenshot`) against the steps in `specs/<flow>.md`.
   Screenshots from this session are exploratory only — never attach them as test evidence.
3. **Generate** — delegate to `playwright-test-generator` for approved plan sections only.
   Output goes to `tests/<E2E_APP>/<flow>/*.spec.ts`; follow `AGENTS.md` (locators, web-first assertions, no `waitForTimeout`, tags `@id`/`@priority`/`@role`/`@severity`).
4. **Run — confirm first (mandatory gate)** — after generating the specs, BEFORE executing any test, stop and ask the user to confirm which output they want:
   "(a) test + laporan PDF, (b) test + laporan Markdown (.md), (c) keduanya, atau (d) test saja tanpa report dan tanpa video?"
   Wait for the answer; never assume.
   - (a) → `npm run test -- --format=pdf` (Playwright test + video + `reports/<E2E_APP>/report.pdf`)
   - (b) → `npm run test -- --format=md` (Playwright test + video + `reports/<E2E_APP>/report.md`)
   - (c) → `npm run test -- --format=both`
   - (d) → `npm run test:only` (test only, `E2E_REPORT=off`, no video, no report)
   Report pass/fail and, for (a)/(b)/(c), the report path.
5. **Heal** — delegate to `playwright-test-healer` only for locator/timing failures.
   If the healer suspects an app bug: **STOP**, show trace/snapshot evidence, do not weaken assertions, do not use `test.fixme()`/`test.skip()`, and ask the user before changing anything.
6. **Report** — regenerate alone with `npm run report` (add `-- --format=md|both` for Markdown) if tests were run directly.

## Switching target app

Only one app is active at a time. To switch: update the `E2E_*` (and `REPORT_*`) block in `.env`, update `USERNAME_LOGIN`/`PASSWORD_LOGIN` in `.env.test` if the app needs a login, then run again. Do not try to run two apps simultaneously; remind the user to restart OpenCode if `.env` changed mid-session.

## Hard rules

- Local/staging only; never production.
- Never commit unless asked.
- Never hardcode credentials; read `.env.test`.
- Stop and ask after planner output, before executing generated specs (PDF / MD / both / test-only), and after healer findings.
