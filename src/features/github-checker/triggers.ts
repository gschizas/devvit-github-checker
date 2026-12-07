import { reddit } from '@devvit/web/server';
import type {
  OnPostFlairUpdateRequest,
  OnPostSubmitRequest,
  T3,
} from '@devvit/web/shared';
import { createGitHubSource } from './github.js';
import { decide, isExemptFlair } from './rules.js';
import { getGitHubCheckerSettings, renderRemovalMessage } from './settings.js';
import {
  clearFilteredForAiFiles,
  isFilteredForAiFiles,
  markFilteredForAiFiles,
  markHandled,
} from './storage.js';
import { parseGitHubRepoUrl } from './url.js';

function asT3(id: string): T3 {
  return (id.startsWith('t3_') ? id : `t3_${id}`) as T3;
}

async function isSubredditModerator(
  authorName: string | undefined,
  subredditName: string | undefined
): Promise<boolean> {
  if (!authorName || authorName === '[deleted]' || !subredditName) return false;
  const user = await reddit.getUserByUsername(authorName);
  if (!user) return false;
  const permissions = await user.getModPermissionsForSubreddit(subredditName);
  return permissions.length > 0;
}

export async function handlePostSubmitGitHubChecker(
  input: OnPostSubmitRequest
): Promise<void> {
  const config = await getGitHubCheckerSettings();
  if (!config.enabled) return;

  const postId = input.post?.id;
  const subredditName = input.subreddit?.name;
  const authorName = input.author?.name;
  if (!postId) return;

  if (await isSubredditModerator(authorName, subredditName)) return;

  // The post model has the authoritative url and flair at submit time.
  const post = await reddit.getPostById(asT3(postId));
  const ref = parseGitHubRepoUrl(post.url);
  if (!ref) return;

  // Triggers can be retried; only evaluate each post once.
  if (!(await markHandled(post.id))) return;

  const decision = await decide(
    createGitHubSource(ref, config.aiFiles),
    config,
    post.flair,
    new Date()
  );

  if (decision.action === 'allow') return;

  console.log(
    `[github-checker] ${decision.action} ${post.id} ${ref.owner}/${ref.repo}: ${decision.reason}`
  );

  if (decision.action === 'filter') {
    await post.filter({ keep: false, reason: decision.reason });
    if (decision.kind === 'ai-files') await markFilteredForAiFiles(post.id);
    return;
  }

  await post.remove();
  if (config.notifyOnRemoval && subredditName && authorName) {
    if (authorName === '[deleted]') return;
    // The message is deliberately generic and never reveals thresholds.
    await reddit.modMail.createConversation({
      subredditName,
      subject: `Your post was removed in r/${subredditName}`,
      body: renderRemovalMessage(config.removalMessage, {
        subreddit: subredditName,
        title: post.title,
      }),
      to: `u/${authorName}`,
      isAuthorHidden: true,
    });
  }
}

// Release posts that were filtered only for AI files once an exempt flair is added.
export async function handlePostFlairUpdateGitHubChecker(
  input: OnPostFlairUpdateRequest
): Promise<void> {
  const postId = input.post?.id;
  if (!postId) return;
  if (!(await isFilteredForAiFiles(postId))) return;

  const config = await getGitHubCheckerSettings();
  if (!config.enabled) return;

  const post = await reddit.getPostById(asT3(postId));
  if (!isExemptFlair(post.flair, config.exemptFlairs)) return;

  // Respect a moderator decision made while the post sat in the queue.
  if (post.approved || post.removedByCategory === 'moderator') {
    await clearFilteredForAiFiles(postId);
    return;
  }

  await post.approve();
  await clearFilteredForAiFiles(postId);
  console.log(`[github-checker] released ${postId} after exempt flair`);
}
