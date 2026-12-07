# Copilot instructions

Devvit Web Reddit mod app (TypeScript, Hono server, Redis) that checks posts linking to GitHub repos via the GitHub REST API and removes or filters them. Requires Node >= 24.

## Commands

- `npm test` – full gate: `tsc --build`, eslint, unit tests, vite build (same steps CI runs).
- `npm run test:types` – `tsc --build`; emits compiled JS (incl. tests) to `dist/types`.
- `npm run lint` – eslint on `src/**/*.{ts,tsx}`.
- `npm run test:unit` – type-builds, then `node --test "dist/types/**/*.test.js"`. Tests run from the **compiled** output, not from `src`.
- Single test: `npm run test:types` then `node --test dist/types/features/github-checker/rules.test.js`.
- `npm run build` – vite bundles the server to `dist/server/index.cjs` (what `devvit.json` points at).
- `npm run dev` – `devvit playtest`; `npm run deploy` runs tests then `devvit upload`.
- `npm run prettier` – formats the whole repo (single quotes, es5 trailing commas); prefer `npx prettier --write <paths>` to avoid unrelated churn.

## Architecture

- `src/index.ts` creates a Hono app and mounts `/internal/triggers` and `/internal/settings`, served via `@devvit/web/server`.
- `devvit.json` is the source of truth for the app surface: triggers, install settings (with `validationEndpoint`s), global secret settings, and permissions (`redis`, `http` domain allowlist for `api.github.com`, `reddit`). Every endpoint string there must match a route in `src/routes/*`.
- `src/routes/*` are thin adapters; all logic is in `src/features/github-checker/`:
  - `url.ts` parses repo URLs; `rules.ts` is the pure decision function (`decide`) fed by a lazy `RepoSource`, so GitHub calls only happen when a rule needs them.
  - `github.ts` is the API client (repo info, commit count from the `Link` header with `per_page=1`, recursive git tree with truncation fallback); `auth.ts` handles none/token/GitHub App auth (RS256 JWT → cached installation token); `storage.ts` holds Redis cache, idempotency, filter markers and rate-limit pause.
  - `triggers.ts` applies actions: `post.remove()` + modmail, or `post.filter({ keep: false, reason })`; the flair-update trigger approves posts filtered only for AI files once an exempt flair is added.

## Conventions

- Fail open: GitHub errors, rate limits and unknown/private repos must never remove or filter a post.
- Removal modmail text is configurable and must not reveal thresholds or which rule failed; real reasons are only logged or shown as the mod-queue filter reason.
- Adding a setting/trigger requires edits in both `devvit.json` and the matching `src/routes/*` file; thresholds and lists have defaults in both `devvit.json` and `settings.ts`.
- Secrets (token, app id, installation id, private key) are global `isSecret` settings; never log or store them elsewhere (only the short-lived installation token is cached in Redis).
- Relative imports use the `.js` extension (ESM + Bundler resolution).
- tsconfig is strict with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`; unused locals/params fail the build.
- Keep pure logic (parsing, matching, rules) separate from Devvit/Redis/fetch code so it can be unit tested with `node:test`.
- `docs/TODO.md` holds the original design notes and open verification items.
