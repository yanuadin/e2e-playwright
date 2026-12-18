import { cpSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

// Generates tests/<app>/ from templates/app/ (seed.spec.ts + global-setup.ts).
const ROOT = path.resolve(import.meta.dirname, '..');
const app = process.argv[2]?.trim();

if (!app) {
  console.error('Usage: npm run new-app <app-id>');
  process.exit(1);
}
if (!/^[a-z0-9][a-z0-9-_]*$/.test(app)) {
  console.error(`[new-app] Invalid app id "${app}". Use lowercase letters, digits, "-" or "_".`);
  process.exit(1);
}

const dest = path.join(ROOT, 'tests', app);
if (existsSync(dest)) {
  console.error(`[new-app] tests/${app} already exists.`);
  process.exit(1);
}

mkdirSync(dest, { recursive: true });
const templates = path.join(ROOT, 'templates', 'app');
for (const file of ['seed.spec.ts', 'global-setup.ts']) {
  const tpl = path.join(templates, `${file}.tpl`);
  if (existsSync(tpl)) cpSync(tpl, path.join(dest, file));
}

console.log(`[new-app] Created tests/${app}/ (seed.spec.ts + global-setup.ts).`);
console.log(
  'Next: set E2E_APP=<app> (and E2E_APP_DIR / E2E_PORT / E2E_BASE_URL) in .env, then adjust the login selectors and landing URL.'
);
