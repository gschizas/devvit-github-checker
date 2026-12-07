# GitHub Checker

A Reddit moderation app (Devvit Web) that checks every new post linking to a GitHub repository and removes or filters it based on configurable rules.

- **Removed** when the repo has too few stars, is too new, has too few commits, or is archived.
- **Filtered to the mod queue** when the repo contains AI/LLM tooling files (e.g. `AGENTS.md`, `CLAUDE.md`) and the post lacks an "AI assisted" flair, or (optionally) when the repo is a fork.

See the [feature README](src/features/github-checker/README.md) for rules, settings and authentication (unauthenticated, personal access token or GitHub App).

## Getting Started

```bash
npm install
npm run dev     # devvit playtest on your test subreddit
```

Set your development subreddit and configure the app in `devvit.json`. GitHub credentials (optional) are global secret settings, e.g. `devvit settings set githubToken`.

## Commands

- `npm run dev`: playtest with live reload
- `npm test`: typecheck, lint, unit tests and build
- `npm run build`: production build to `dist/server`
- `npm run deploy`: run tests, then upload a new version
- `npm run launch`: publish for review

## Structure

```text
src/
├── index.ts                      # Hono server setup
├── routes/
│   ├── triggers.ts               # onPostSubmit / onPostFlairUpdate endpoints
│   └── settings.ts               # Settings validation endpoints
└── features/github-checker/      # All feature logic and tests
```

Triggers, settings and permissions (including the `api.github.com` HTTP domain) are declared in `devvit.json`; every endpoint there must match a route in `src/routes`. Planning notes: [docs/TODO.md](docs/TODO.md).
