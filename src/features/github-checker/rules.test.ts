import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  decide,
  isExemptFlair,
  matchAiFiles,
  type RepoInfo,
  type RepoSource,
  type RuleConfig,
} from './rules.js';

const NOW = new Date('2026-06-01T00:00:00Z');

const config: RuleConfig = {
  minStars: 20,
  minAgeDays: 30,
  minCommits: 10,
  removeArchived: true,
  filterForks: false,
  aiFiles: ['.github/copilot_instructions', 'AGENTS.md', '.cursor/'],
  exemptFlairs: ['ai assisted'],
};

const goodRepo: RepoInfo = {
  stars: 100,
  createdAt: '2025-01-01T00:00:00Z',
  archived: false,
  fork: false,
  defaultBranch: 'main',
};

function source(
  repo: Partial<RepoInfo> | undefined,
  commits = 50,
  paths: string[] = ['README.md']
): RepoSource {
  return {
    getRepo: () => Promise.resolve(repo && { ...goodRepo, ...repo }),
    getCommitCount: () => Promise.resolve(commits),
    getPaths: () => Promise.resolve(paths),
  };
}

void test('matches AI files with flexible separators, extensions and dirs', () => {
  assert.deepEqual(
    matchAiFiles(
      [
        '.github/copilot-instructions.md',
        'src/AGENTS.md',
        '.cursor/rules/a.mdc',
      ],
      config.aiFiles
    ),
    ['.github/copilot-instructions.md', '.cursor/rules/a.mdc']
  );
});

void test('matches exempt flairs by text or template id', () => {
  assert.equal(isExemptFlair({ text: 'AI Assisted' }, ['ai assisted']), true);
  assert.equal(isExemptFlair({ templateId: 'ABC' }, ['abc']), true);
  assert.equal(isExemptFlair({ text: 'Other' }, ['ai assisted']), false);
  assert.equal(isExemptFlair(undefined, ['ai assisted']), false);
});

void test('removes on stars, age, archived and commits', async () => {
  for (const s of [
    source({ stars: 19 }),
    source({ createdAt: '2026-05-10T00:00:00Z' }),
    source({ archived: true }),
    source({}, 9),
  ]) {
    assert.equal((await decide(s, config, undefined, NOW)).action, 'remove');
  }
});

void test('allows a repo that meets all thresholds', async () => {
  const decision = await decide(source({}), config, undefined, NOW);
  assert.deepEqual(decision, { action: 'allow' });
});

void test('does not act when the repo is unknown', async () => {
  const decision = await decide(source(undefined), config, undefined, NOW);
  assert.deepEqual(decision, { action: 'allow' });
});

void test('filters AI files unless flair is exempt; removal wins', async () => {
  const ai = source({}, 50, ['AGENTS.md']);
  assert.equal((await decide(ai, config, undefined, NOW)).action, 'filter');
  assert.equal(
    (await decide(ai, config, { text: 'AI assisted' }, NOW)).action,
    'allow'
  );
  const both = source({ stars: 1 }, 50, ['AGENTS.md']);
  assert.equal((await decide(both, config, undefined, NOW)).action, 'remove');
});

void test('filters forks only when enabled, regardless of flair', async () => {
  const fork = source({ fork: true });
  assert.equal((await decide(fork, config, undefined, NOW)).action, 'allow');
  const decision = await decide(
    fork,
    { ...config, filterForks: true },
    { text: 'AI assisted' },
    NOW
  );
  assert.equal(decision.action, 'filter');
});
