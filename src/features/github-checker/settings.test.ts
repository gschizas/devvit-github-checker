import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  parseAuthMode,
  parseList,
  parseNonNegativeInt,
  renderRemovalMessage,
  validateGitHubThreshold,
} from './settings.js';

void test('parses lists from lines and commas, lowercased and unique', () => {
  assert.deepEqual(parseList('AGENTS.md, CLAUDE.md\nagents.md\n\n'), [
    'agents.md',
    'claude.md',
  ]);
  assert.deepEqual(parseList(undefined), []);
});

void test('falls back for invalid numbers and auth modes', () => {
  assert.equal(parseNonNegativeInt(5.9, 1), 5);
  assert.equal(parseNonNegativeInt(-1, 7), 7);
  assert.equal(parseNonNegativeInt(undefined, 7), 7);
  assert.equal(parseAuthMode(['app']), 'app');
  assert.equal(parseAuthMode('token'), 'token');
  assert.equal(parseAuthMode('bogus'), 'none');
});

void test('rejects negative or fractional thresholds', () => {
  assert.equal(
    validateGitHubThreshold({ value: -1, isEditing: true }).success,
    false
  );
  assert.equal(
    validateGitHubThreshold({ value: 1.5, isEditing: true }).success,
    false
  );
  assert.equal(
    validateGitHubThreshold({ value: 0, isEditing: true }).success,
    true
  );
});

void test('renders removal message placeholders', () => {
  assert.equal(
    renderRemovalMessage('{title} in r/{subreddit}', {
      subreddit: 'x',
      title: 'T',
    }),
    'T in r/x'
  );
});
