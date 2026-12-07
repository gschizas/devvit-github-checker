# Copilot instructions

Devvit Web Reddit mod tool (TypeScript, Hono server, Redis) built as a template of feature-isolated modules. Requires Node >= 24.

## Commands

- `npm test` – full gate: `tsc --build`, eslint, unit tests, vite build (same steps CI runs).
- `npm run test:types` – `tsc --build`; emits compiled JS (incl. tests) to `dist/types`.
- `npm run lint` – eslint on `src/**/*.{ts,tsx}`.
- `npm run test:unit` – type-builds, then `node --test "dist/types/**/*.test.js"`. Tests run from the **compiled** output, not from `src`.
- Single test: `npm run test:types` then `node --test dist/types/features/banned-words/matching.test.js`.
- `npm run build` – vite bundles the server to `dist/server/index.cjs` (what `devvit.json` points at).
- `npm run dev` – `devvit playtest`; `npm run deploy` runs tests then `devvit upload`.
- `npm run prettier` – format (single quotes, es5 trailing commas, preserved quote props).

## Architecture

- `src/index.ts` creates a Hono app and mounts routers under `/internal/{menu,form,triggers,scheduler,settings}` plus `/api`. It's served via `@devvit/web/server`.
- `devvit.json` is the source of truth for the app surface: menu items, forms, triggers, scheduler tasks, install settings (with `validationEndpoint`s), and permissions. Every endpoint string there must match a route in `src/routes/*`.
- `src/routes/*` are thin adapters; logic lives in `src/features/<feature>/` (mop, keyword-votes, banned-words, scheduler-megathread, flair-updater). Typical files: `settings.ts` (read/validate settings, feature toggle), `storage.ts` (Redis keys), `triggers.ts`/`handlers.ts`, `render.ts`, `matching.ts`, plus colocated `*.test.ts` and a feature `README.md`.
- Features must stay self-contained: removing one = delete its folder, unwire it in `src/routes/*` and `devvit.json`.
- `src/routes/triggers.ts` fans each event out to all interested features with `Promise.all` and wraps each in `runFeatureSafely(name, fn)` so one feature's failure never breaks the others. New trigger handlers must use this wrapper.

## Conventions

- Adding a feature/setting/menu/trigger requires edits in both `devvit.json` and the matching `src/routes/*` file.
- Features are opt-in: each has an `...Enabled` boolean subreddit setting (default `false`) checked in its `settings.ts`; handlers fast-exit when disabled. Settings are re-read on every event, not cached.
- Relative imports use the `.js` extension (ESM + Bundler resolution).
- Devvit payload IDs may lack the `t1_`/`t3_` prefix; normalize (see `asT1`/`asT3` in `banned-words/triggers.ts`) before `reddit.get*ById`.
- tsconfig is strict with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`; unused locals/params fail the build.
- Pure logic (parsing, matching, rendering, date math) is split into small modules so it can be unit tested without Devvit APIs; tests use `node:test`.
- README.md mentions `npm run login`/`type-check` scripts that don't exist in `package.json`; use the scripts above.
