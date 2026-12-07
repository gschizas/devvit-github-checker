import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseGitHubRepoUrl } from './url.js';

void test('parses repo urls with extra path, query and .git suffix', () => {
  const expected = { owner: 'octo-cat', repo: 'hello.world' };
  assert.deepEqual(
    parseGitHubRepoUrl('https://github.com/octo-cat/hello.world'),
    expected
  );
  assert.deepEqual(
    parseGitHubRepoUrl('https://www.github.com/octo-cat/hello.world.git'),
    expected
  );
  assert.deepEqual(
    parseGitHubRepoUrl(
      'https://github.com/octo-cat/hello.world/tree/main?x=1#y'
    ),
    expected
  );
});

void test('rejects non-repo links', () => {
  assert.equal(parseGitHubRepoUrl(undefined), undefined);
  assert.equal(parseGitHubRepoUrl('not a url'), undefined);
  assert.equal(parseGitHubRepoUrl('https://github.com/octocat'), undefined);
  assert.equal(parseGitHubRepoUrl('https://github.com/orgs/foo'), undefined);
  assert.equal(parseGitHubRepoUrl('https://gitlab.com/a/b'), undefined);
  assert.equal(
    parseGitHubRepoUrl('https://github.com.evil.com/a/b'),
    undefined
  );
});
