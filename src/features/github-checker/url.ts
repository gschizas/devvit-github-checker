export type RepoRef = { owner: string; repo: string };

// Top-level github.com paths that are never user/org names.
const RESERVED_OWNERS = new Set([
  'about',
  'apps',
  'collections',
  'contact',
  'events',
  'explore',
  'features',
  'gist',
  'issues',
  'login',
  'marketplace',
  'new',
  'notifications',
  'orgs',
  'pricing',
  'pulls',
  'search',
  'settings',
  'sponsors',
  'topics',
  'trending',
  'users',
]);

export function parseGitHubRepoUrl(
  url: string | undefined
): RepoRef | undefined {
  if (!url) return undefined;

  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return undefined;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return undefined;
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') return undefined;

  const [owner, rawRepo] = parsed.pathname.split('/').filter(Boolean);
  if (!owner || !rawRepo) return undefined;
  if (RESERVED_OWNERS.has(owner.toLowerCase())) return undefined;

  const repo = rawRepo.replace(/\.git$/i, '');
  if (!/^[A-Za-z0-9-]+$/.test(owner)) return undefined;
  if (!/^[A-Za-z0-9._-]+$/.test(repo) || repo === '.' || repo === '..') {
    return undefined;
  }

  return { owner, repo };
}
