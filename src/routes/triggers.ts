import { Hono } from 'hono';
import type {
  OnPostFlairUpdateRequest,
  OnPostSubmitRequest,
  TriggerResponse,
} from '@devvit/web/shared';
import {
  handlePostFlairUpdateGitHubChecker,
  handlePostSubmitGitHubChecker,
} from '../features/github-checker/triggers.js';

// Router for trigger endpoints declared in devvit.json/triggers.
export const triggers = new Hono();

// Log failures instead of returning an error so Devvit does not retry the event.
async function runSafely(
  name: string,
  runner: () => Promise<void>
): Promise<void> {
  try {
    await runner();
  } catch (error) {
    console.error(`[triggers] "${name}" failed`, error);
  }
}

triggers.post('/on-post-submit', async (c) => {
  const input = await c.req.json<OnPostSubmitRequest>();
  await runSafely('github-checker:on-post-submit', () =>
    handlePostSubmitGitHubChecker(input)
  );
  return c.json<TriggerResponse>({}, 200);
});

triggers.post('/on-post-flair-update', async (c) => {
  const input = await c.req.json<OnPostFlairUpdateRequest>();
  await runSafely('github-checker:on-post-flair-update', () =>
    handlePostFlairUpdateGitHubChecker(input)
  );
  return c.json<TriggerResponse>({}, 200);
});
