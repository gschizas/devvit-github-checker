export type RepoInfo = {
  stars: number;
  createdAt: string;
  archived: boolean;
  fork: boolean;
  defaultBranch: string;
};

export type RuleConfig = {
  minStars: number;
  minAgeDays: number;
  minCommits: number;
  removeArchived: boolean;
  filterForks: boolean;
  aiFiles: string[];
  exemptFlairs: string[];
};

export type PostFlair = {
  text?: string | undefined;
  templateId?: string | undefined;
};

export type FilterKind = 'ai-files' | 'fork';

export type Decision =
  | { action: 'allow' }
  | { action: 'remove'; reason: string }
  | { action: 'filter'; kind: FilterKind; reason: string };

// Each lookup is a separate GitHub API call, so they are only awaited when needed.
export type RepoSource = {
  getRepo(): Promise<RepoInfo | undefined>;
  getCommitCount(): Promise<number>;
  getPaths(): Promise<string[]>;
};

const DAY_MS = 86_400_000;

// "_" and "-" are interchangeable so ".github/copilot_instructions" matches
// ".github/copilot-instructions.md".
function canonical(path: string): string {
  return path.trim().toLowerCase().replaceAll('_', '-');
}

// Patterns are root-anchored: "dir/" matches a directory, "name*" a prefix,
// and a bare name matches that file with or without an extension.
export function matchAiFiles(paths: string[], patterns: string[]): string[] {
  const canonicalPatterns = patterns.map(canonical).filter(Boolean);
  const matches: string[] = [];

  for (const path of paths) {
    const candidate = canonical(path);
    const isMatch = canonicalPatterns.some((pattern) => {
      if (pattern.endsWith('/')) return candidate.startsWith(pattern);
      if (pattern.endsWith('*')) {
        return candidate.startsWith(pattern.slice(0, -1));
      }
      return candidate === pattern || candidate.startsWith(`${pattern}.`);
    });
    if (isMatch) matches.push(path);
  }

  return matches;
}

export function isExemptFlair(
  flair: PostFlair | undefined,
  exemptFlairs: string[]
): boolean {
  if (!flair) return false;
  const text = flair.text?.trim().toLowerCase();
  const templateId = flair.templateId?.trim().toLowerCase();
  return exemptFlairs.some((entry) => entry === text || entry === templateId);
}

export async function decide(
  source: RepoSource,
  config: RuleConfig,
  flair: PostFlair | undefined,
  now: Date
): Promise<Decision> {
  const repo = await source.getRepo();
  // Unknown repo (private/deleted/not found): never act on missing data.
  if (!repo) return { action: 'allow' };

  if (repo.stars < config.minStars) {
    return {
      action: 'remove',
      reason: `stars ${repo.stars} < ${config.minStars}`,
    };
  }

  const ageDays = (now.getTime() - new Date(repo.createdAt).getTime()) / DAY_MS;
  if (ageDays < config.minAgeDays) {
    return {
      action: 'remove',
      reason: `age ${ageDays.toFixed(1)}d < ${config.minAgeDays}d`,
    };
  }

  if (config.removeArchived && repo.archived) {
    return { action: 'remove', reason: 'repository is archived' };
  }

  const commits = await source.getCommitCount();
  if (commits < config.minCommits) {
    return {
      action: 'remove',
      reason: `commits ${commits} < ${config.minCommits}`,
    };
  }

  if (config.filterForks && repo.fork) {
    return { action: 'filter', kind: 'fork', reason: 'Repository is a fork' };
  }

  if (config.aiFiles.length > 0 && !isExemptFlair(flair, config.exemptFlairs)) {
    const matches = matchAiFiles(await source.getPaths(), config.aiFiles);
    if (matches.length > 0) {
      return {
        action: 'filter',
        kind: 'ai-files',
        reason: `Repository contains AI tooling files: ${matches.slice(0, 5).join(', ')}`,
      };
    }
  }

  return { action: 'allow' };
}
