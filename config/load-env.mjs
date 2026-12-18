import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

// Loads env files (BOM-tolerant); existing process env wins over file values.
export function loadEnvFiles(root, files = ['.env', '.env.test']) {
  for (const file of files) {
    const filePath = path.join(root, file);
    if (!existsSync(filePath)) continue;
    const parsed = parseEnv(readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
    for (const [key, value] of Object.entries(parsed)) {
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
}
