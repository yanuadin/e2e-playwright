# tests/

One folder per target app: `tests/<app>/`.

Generate a new app folder with:

```bash
npm run new-app <app-id>
```

This copies `seed.spec.ts` and `global-setup.ts` from `templates/app/`. Set `E2E_APP=<app-id>` in `.env`, then adjust the login selectors and landing URL in the generated files.

Generated `tests/<app>/` folders are committed. Only `.auth/` (login state) and `example-output.pdf` (local-only sample) are gitignored.
