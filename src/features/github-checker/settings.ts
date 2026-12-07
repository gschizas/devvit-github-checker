import { settings } from '@devvit/web/server';
import type {
  SettingsValidationRequest,
  SettingsValidationResponse,
} from '@devvit/web/shared';
import type { RuleConfig } from './rules.js';

export type AuthMode = 'none' | 'token' | 'app';

export type GitHubCheckerSettings = RuleConfig & {
  enabled: boolean;
  notifyOnRemoval: boolean;
  removalMessage: string;
};

export const DEFAULT_MIN_STARS = 20;
export const DEFAULT_MIN_AGE_DAYS = 30;
export const DEFAULT_MIN_COMMITS = 10;

export const DEFAULT_AI_FILES = [
  '.github/copilot-instructions.md',
  '.github/instructions/',
  '.github/agents/',
  '.github/prompts/',
  '.github/workflows/copilot-setup-steps.yml',
  'AGENTS.md',
  'CLAUDE.md',
  'GEMINI.md',
  'QWEN.md',
  '.claude/',
  '.codex/',
  '.gemini/',
  '.cursorrules',
  '.cursor/',
  '.windsurfrules',
  '.windsurf/',
  '.clinerules',
  '.roo/',
  '.roorules',
  '.aider*',
  'CONVENTIONS.md',
  '.junie/',
  '.continuerules',
  '.continue/',
  '.kiro/',
];

export const DEFAULT_REMOVAL_MESSAGE =
  "Your post in r/{subreddit} was removed because the linked repository does not meet this community's requirements.";

// Parse a one-per-line or comma-separated list, lowercased and de-duplicated.
export function parseList(raw: string | undefined): string[] {
  if (!raw) return [];
  const values = raw
    .split(/[\n,]+/)
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(values)];
}

export function parseNonNegativeInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return value >= 0 ? Math.floor(value) : fallback;
}

// Select settings may be returned as a string or a single-item array.
export function parseAuthMode(value: unknown): AuthMode {
  const raw: unknown = Array.isArray(value) ? (value[0] as unknown) : value;
  return raw === 'token' || raw === 'app' ? raw : 'none';
}

export function renderRemovalMessage(
  template: string,
  values: { subreddit: string; title: string }
): string {
  return template
    .replaceAll('{subreddit}', values.subreddit)
    .replaceAll('{title}', values.title);
}

export async function getGitHubCheckerSettings(): Promise<GitHubCheckerSettings> {
  const rawAiFiles = await settings.get<string>('githubAiFiles');
  const removalMessage = (
    await settings.get<string>('githubRemovalMessage')
  )?.trim();

  return {
    enabled: Boolean(await settings.get<boolean>('githubCheckerEnabled')),
    minStars: parseNonNegativeInt(
      await settings.get<number>('githubMinStars'),
      DEFAULT_MIN_STARS
    ),
    minAgeDays: parseNonNegativeInt(
      await settings.get<number>('githubMinAgeDays'),
      DEFAULT_MIN_AGE_DAYS
    ),
    minCommits: parseNonNegativeInt(
      await settings.get<number>('githubMinCommits'),
      DEFAULT_MIN_COMMITS
    ),
    removeArchived:
      (await settings.get<boolean>('githubRemoveArchived')) ?? true,
    filterForks: Boolean(await settings.get<boolean>('githubFilterForks')),
    aiFiles:
      rawAiFiles === undefined
        ? DEFAULT_AI_FILES.map((entry) => entry.toLowerCase())
        : parseList(rawAiFiles),
    exemptFlairs: parseList(
      await settings.get<string>('githubFilterExemptFlairs')
    ),
    notifyOnRemoval:
      (await settings.get<boolean>('githubNotifyOnRemoval')) ?? true,
    removalMessage: removalMessage || DEFAULT_REMOVAL_MESSAGE,
  };
}

export function validateGitHubThreshold(
  request: SettingsValidationRequest<number>
): SettingsValidationResponse {
  const { value } = request;
  if (value === undefined) return { success: true };
  if (!Number.isInteger(value) || value < 0) {
    return { success: false, error: 'Must be a whole number, 0 or greater.' };
  }
  return { success: true };
}

export function validateGitHubList(
  request: SettingsValidationRequest<string>
): SettingsValidationResponse {
  if (parseList(request.value).some((entry) => entry.length > 200)) {
    return {
      success: false,
      error: 'Each entry must be 200 characters or fewer.',
    };
  }
  return { success: true };
}

export function validateGitHubRemovalMessage(
  request: SettingsValidationRequest<string>
): SettingsValidationResponse {
  const value = request.value?.trim() ?? '';
  if (value.length === 0 || value.length > 5000) {
    return {
      success: false,
      error: 'Message must be between 1 and 5000 characters.',
    };
  }
  return { success: true };
}
