# TODO: GitHub repo checker

New feature: `src/features/github-checker/`. On each new submission linking to a GitHub repo, query the public GitHub API and remove or filter the post based on configurable rules.

## Behavior

### Trigger
- `onPostSubmit` (add handler to `src/routes/triggers.ts` via `runFeatureSafely`).
- Skip when disabled, when the author is a moderator (same approach as banned-words), or when the post has no URL.
- Parse `post.url`: only `https://github.com/{owner}/{repo}` (optional `www.`, trailing path, `.git`, query or fragment is ignored). Anything else is ignored (decided; non-repo links are already blocked by native Reddit controls).

### Rule 1: remove (any one is enough; all thresholds configurable)
| Rule | Default | Source |
| --- | --- | --- |
| stars < `minStars` | 20 | `stargazers_count` |
| repo age < `minAgeDays` | 30 | `created_at` |
| commits < `minCommits` | 10 | see "Commit count" |
| repo is archived (`githubRemoveArchived`, default on) | on | `archived` |

Fork handling (`githubFilterForks`, default off): when on, forks (`fork: true`) are filtered to the mod queue (not removed), regardless of flair.

### Rule 2: filter (AI/LLM config files)
- Applies if the repo contains any file from the configured list **and** the post has no flair or none of the configured "AI assisted" flairs. Those flairs exempt the post from this rule only, not from Rule 1. The flairs don't exist yet, so the setting must accept flair text and/or template IDs and default to empty.
- Action: `reddit.filter(postId, { keep: false, reason })` (the "filter content to mod queue" call used by bot-bouncer, available in our `@devvit/reddit` 0.15.6 `RedditClient.filter`). Verify what `keep: false` means in its `FilterOptions` typings.
- Default list (configurable, one per line): `.github/copilot-instructions.md`, `.github/copilot_instructions` (as written in the request; match both `-`/`_` spellings and any extension), `.github/instructions/`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursorrules`, `.cursor/rules/`, `.windsurfrules`, `.clinerules`, `.aider*`, `CONVENTIONS.md`, `.claude/`, `.codex/`, `.junie/`, `.roo/`, `.continuerules`, `copilot-setup-steps.yml`.
- Entries ending in `/` match a directory prefix. Matching is case-insensitive.
- Removal (Rule 1) wins over filter (Rule 2).

### Settings (add to `devvit.json` `settings.subreddit` with validation endpoints, plus `settings.ts` parsing)
- `githubCheckerEnabled` (boolean, default false)
- `githubMinStars`, `githubMinAgeDays`, `githubMinCommits` (numbers, validated as non-negative integers)
- `githubRemoveArchived` (boolean, default true), `githubFilterForks` (boolean, default false)
- `githubAiFiles` (paragraph, newline or comma separated)
- `githubFilterExemptFlairs` (paragraph, "AI assisted" flair text or template IDs)
- `githubRemovalMessage` (paragraph, modmail body sent to the author on removal; supports `{subreddit}`, `{title}` placeholders). It must be generic and must **not** reveal the thresholds or which specific rule failed (default e.g. "Your post was removed because the linked repository does not meet this subreddit's requirements."). Log the actual reason server-side only. Toggle `githubNotifyOnRemoval` (default true).
- `githubAuthMode` (select: none/token/app) and secrets `githubToken`, `githubAppId`, `githubAppInstallationId`, `githubAppPrivateKey` (global secret settings)

## Authentication (optional; unauthenticated is the default)
Auth mode setting `githubAuthMode`: `none` | `token` | `app`. All public data only, so no scopes/permissions beyond read-only public access are needed.
- `none`: no `Authorization` header (60 req/hour per IP).
- `token`: personal access token (fine-grained, no permissions needed, or classic with no scopes), sent as `Authorization: Bearer <token>` (5,000 req/hour).
- `app`: GitHub App (app id, installation id, private key PEM). Sign a short-lived RS256 JWT with Node `crypto`, exchange via `POST /app/installations/{id}/access_tokens`, cache the installation token in Redis until shortly before `expires_at`, send as `Authorization: Bearer`. (Assumes "custom app" means a GitHub App rather than an OAuth App; confirm.)
- Secrets must be stored as Devvit secret app settings (`settings.global` with `isSecret: true`, set via `devvit settings set`), never in `devvit.json` or Redis. Never log them or include them in modmail/errors.
- On 401/403 with credentials configured, log a clear error and fail open; do not silently fall back to unauthenticated if that would blow the quota.

## GitHub API
1. `GET https://api.github.com/repos/{owner}/{repo}`: `stargazers_count`, `created_at`, `default_branch`, `archived`, `fork`. 404 means repo missing or private.
2. **Commit count**: no direct field. `GET /repos/{owner}/{repo}/commits?per_page=1`, then read the page number from the `Link` header `rel="last"`. With no `Link` header the count is the length of the array (0 or 1).
3. **File check**: one call, `GET /repos/{owner}/{repo}/git/trees/{default_branch}?recursive=1`, then match paths locally. This avoids one request per file. If `truncated: true`, fall back to `GET /contents/{path}` for each non-directory entry.
- Send `User-Agent` and `Accept: application/vnd.github+json` headers.
- Only call step 3 if Rule 1 did not already remove the post (saves quota).

## Constraints and risks
- Unauthenticated limit is 60 requests/hour per IP. Devvit egress IPs are likely shared, so quota may be exhausted quickly; recommend `token` or `app` mode for real use. Mitigate: cache results in Redis (TTL, e.g. 6h) keyed by `owner/repo`, read `x-ratelimit-remaining`/`x-ratelimit-reset`, and **fail open** (do nothing, log) on 403/429/network errors rather than removing posts.
- Devvit `fetch` needs `api.github.com` declared in `devvit.json` under `permissions.http.domains` (may require Reddit approval for the domain). Confirm before building.
- Idempotency: store a Redis marker per post id so retried triggers do not act twice.
- Never remove a post because of an API error or ambiguous data.

## Implementation steps
1. [ ] Verify `permissions.http` domain allowlisting works for `api.github.com` in playtest.
2. [x] Research "filter": use `reddit.filter(id, { keep, reason })` (bot-bouncer `handleClientPostOrComment.ts`). Confirm option semantics in playtest.
2b. [ ] `auth.ts` + test: token/app auth, JWT signing, installation-token caching.
3. [ ] `url.ts` + test: parse GitHub repo URLs.
4. [ ] `settings.ts` + test: parse/validate settings; add entries and validation routes in `devvit.json` and `src/routes/settings.ts`.
5. [ ] `github.ts` + test: API client (repo info, commit count via `Link` header, tree listing, rate-limit handling, Redis cache).
6. [ ] `rules.ts` + test: pure decision function `(repoInfo, config, flair) -> allow | remove | filter` with reasons.
7. [ ] `triggers.ts`: handler for post submit; apply action; mod note/log of the reason.
8. [ ] Wire into `src/routes/triggers.ts`.
9. [ ] Flair re-check handler (`onPostFlairUpdate`) + Redis filter markers.
10. [ ] Feature `README.md`; update root README features list and project structure.
11. [ ] `npm test`, then playtest on a dev subreddit with: low-star repo, new repo, few-commit repo, archived repo, fork, repo with `AGENTS.md` with and without flair, flair added after filtering, non-GitHub link.

## Decisions
- Non-repo links: ignored.
- Exempt flairs ("AI assisted"): only bypass the AI-files filter.
- Filter: `reddit.filter`.
- Removal modmail: yes, configurable text, no limits revealed.
- Custom app = GitHub App.
- Archived repos: removed by default (Rule 1, setting `githubRemoveArchived`, default true).
- Forks: no special handling by default; `githubFilterForks` (default false) sends forks to the mod queue regardless of flair.
- Flair re-check: yes, see below.

## Flair re-check
- Subscribe to the post flair update trigger (`onPostFlairUpdate`; verify it exists in Devvit 0.15.6 and add to `devvit.json` triggers and `src/routes/triggers.ts`).
- When the flair changes on a post that **this feature filtered for Rule 2 only** (tracked in Redis as `postId -> reason`), and it now has an exempt "AI assisted" flair, release it from the mod queue (approve) and clear the marker.
- If a moderator already acted on the post (approved/removed), do nothing. Never release posts filtered for other reasons (e.g. forks), and never touch removed posts.
- Reverse case (exempt flair removed later) is not handled; the post stays as is.
- Skip the GitHub API on re-check by storing the Rule 2 verdict in Redis with the filter marker.

## Open questions
None outstanding.

