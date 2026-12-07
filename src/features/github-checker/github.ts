import { getAuthHeaders } from './auth.js';
import type { RepoInfo, RepoSource } from './rules.js';
import { cached, getRateLimitedUntil, setRateLimitedUntil } from './storage.js';
import type { RepoRef } from './url.js';

const API = 'https://api.github.com';

export class GitHubApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

// The last page number with per_page=1 equals the total commit count.
export function parseLastPage(linkHeader: string | null): number | undefined {
  if (!linkHeader) return undefined;
  for (const part of linkHeader.split(',')) {
    if (!/rel="last"/.test(part)) continue;
    const page = /[?&]page=(\d+)/.exec(part);
    if (page?.[1]) return Number.parseInt(page[1], 10);
  }
  return undefined;
}

async function request(path: string): Promise<Response> {
  const limitedUntil = await getRateLimitedUntil();
  if (limitedUntil !== undefined && limitedUntil > Date.now()) {
    throw new GitHubApiError(429, 'GitHub API rate limit active; skipping.');
  }

  const response = await fetch(`${API}${path}`, {
    headers: await getAuthHeaders(),
  });

  const rateLimited =
    response.status === 429 ||
    (response.status === 403 &&
      (response.headers.get('x-ratelimit-remaining') === '0' ||
        response.headers.has('retry-after')));
  if (rateLimited) {
    const reset = Number(response.headers.get('x-ratelimit-reset'));
    const retryAfter = Number(response.headers.get('retry-after'));
    await setRateLimitedUntil(
      reset > 0
        ? reset * 1000
        : Date.now() + (retryAfter > 0 ? retryAfter : 60) * 1000
    );
    throw new GitHubApiError(response.status, 'GitHub API rate limited.');
  }
  return response;
}

async function getJson<T>(path: string): Promise<T | undefined> {
  const response = await request(path);
  if (response.status === 404) return undefined;
  if (!response.ok) {
    throw new GitHubApiError(
      response.status,
      `GitHub API ${path} failed with status ${response.status}.`
    );
  }
  return (await response.json()) as T;
}

type RepoResponse = {
  stargazers_count: number;
  created_at: string;
  archived: boolean;
  fork: boolean;
  default_branch: string;
};

type TreeResponse = {
  tree: { path: string; type: string; sha: string }[];
  truncated: boolean;
};

async function fetchRepo(ref: RepoRef): Promise<RepoInfo | undefined> {
  const data = await getJson<RepoResponse>(`/repos/${ref.owner}/${ref.repo}`);
  if (!data) return undefined;
  return {
    stars: data.stargazers_count,
    createdAt: data.created_at,
    archived: data.archived,
    fork: data.fork,
    defaultBranch: data.default_branch,
  };
}

async function fetchCommitCount(ref: RepoRef): Promise<number> {
  const response = await request(
    `/repos/${ref.owner}/${ref.repo}/commits?per_page=1`
  );
  // 409 is returned for an empty repository.
  if (response.status === 409) return 0;
  if (!response.ok) {
    throw new GitHubApiError(
      response.status,
      `GitHub commits lookup failed with status ${response.status}.`
    );
  }
  const lastPage = parseLastPage(response.headers.get('link'));
  if (lastPage !== undefined) return lastPage;
  const commits = (await response.json()) as unknown[];
  return commits.length;
}

// Recursive trees are capped by GitHub; when truncated, fall back to the root
// plus only the top-level directories that the configured patterns can match.
async function fetchPaths(
  ref: RepoRef,
  branch: string,
  patterns: string[]
): Promise<string[]> {
  const base = `/repos/${ref.owner}/${ref.repo}/git/trees`;
  const full = await getJson<TreeResponse>(
    `${base}/${encodeURIComponent(branch)}?recursive=1`
  );
  if (!full) return [];
  if (!full.truncated) return full.tree.map((entry) => entry.path);

  const root = await getJson<TreeResponse>(
    `${base}/${encodeURIComponent(branch)}`
  );
  if (!root) return [];

  const wantedDirs = new Set(
    patterns
      .filter((pattern) => pattern.includes('/'))
      .map((pattern) =>
        pattern.split('/')[0]?.toLowerCase().replaceAll('_', '-')
      )
  );
  const paths = root.tree.map((entry) => entry.path);
  for (const entry of root.tree) {
    const name = entry.path.toLowerCase().replaceAll('_', '-');
    if (entry.type !== 'tree' || !wantedDirs.has(name)) continue;
    const sub = await getJson<TreeResponse>(`${base}/${entry.sha}?recursive=1`);
    for (const child of sub?.tree ?? [])
      paths.push(`${entry.path}/${child.path}`);
  }
  return paths;
}

export function createGitHubSource(
  ref: RepoRef,
  aiFilePatterns: string[]
): RepoSource {
  const key = `githubChecker:cache:${ref.owner}/${ref.repo}`.toLowerCase();
  let repo: Promise<RepoInfo | undefined> | undefined;

  const getRepo = (): Promise<RepoInfo | undefined> => {
    repo ??= cached(`${key}:repo`, () => fetchRepo(ref));
    return repo;
  };

  return {
    getRepo,
    getCommitCount: () => cached(`${key}:commits`, () => fetchCommitCount(ref)),
    getPaths: async () => {
      const info = await getRepo();
      if (!info) return [];
      return cached(`${key}:paths:${info.defaultBranch}`, () =>
        fetchPaths(ref, info.defaultBranch, aiFilePatterns)
      );
    },
  };
}
