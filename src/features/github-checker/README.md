# GitHub Repo Checker

Checks every new post that links to a `github.com/{owner}/{repo}` repository using the GitHub REST API. Posts that are not GitHub repo links are ignored. Moderators are exempt.

## Rules

Removal (any one is enough, thresholds configurable):

- fewer than `githubMinStars` stars (default 20)
- repository younger than `githubMinAgeDays` (default 30)
- fewer than `githubMinCommits` commits (default 10)
- archived repository (`githubRemoveArchived`, default on)

Removed authors get a modmail with `githubRemovalMessage` (placeholders `{subreddit}`, `{title}`). Keep it generic; the actual reason is only logged.

Filtered to the mod queue (`reddit.filter`):

- the repo contains any file from `githubAiFiles` (root-anchored; `dir/` matches a directory, `name*` a prefix; case-insensitive; `_` equals `-`), unless the post has a flair listed in `githubFilterExemptFlairs` (flair text or template ID)
- forks, when `githubFilterForks` is on (default off), regardless of flair

Adding an exempt flair later releases a post that was filtered only for AI files (unless a moderator already approved/removed it).

## Authentication

`githubAuthMode`: `none` (60 requests/hour per IP, likely shared on Devvit), `token` (personal access token, no scopes), or `app` (GitHub App). Secrets are global app settings set with `devvit settings set`: `githubToken`, `githubAppId`, `githubAppInstallationId`, `githubAppPrivateKey` (PEM with `\n` escapes, or base64 PEM).

## Behavior notes

- API results are cached in Redis for 6 hours per repo; a rate limit pauses all lookups until GitHub's reset time.
- API errors, rate limits or unknown (404/private) repos never remove or filter a post.
- Needs `api.github.com` in `permissions.http.domains` in `devvit.json`.
