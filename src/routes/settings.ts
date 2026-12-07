import { Hono } from 'hono';
import type {
  SettingsValidationRequest,
  SettingsValidationResponse,
} from '@devvit/web/shared';
import {
  validateGitHubList,
  validateGitHubRemovalMessage,
  validateGitHubThreshold,
} from '../features/github-checker/settings.js';

// Server-side validation endpoints referenced from devvit.json settings.
export const settingsRoutes = new Hono();

settingsRoutes.post('/validate-github-threshold', async (c) => {
  const request = await c.req.json<SettingsValidationRequest<number>>();
  return c.json<SettingsValidationResponse>(
    validateGitHubThreshold(request),
    200
  );
});

settingsRoutes.post('/validate-github-list', async (c) => {
  const request = await c.req.json<SettingsValidationRequest<string>>();
  return c.json<SettingsValidationResponse>(validateGitHubList(request), 200);
});

settingsRoutes.post('/validate-github-removal-message', async (c) => {
  const request = await c.req.json<SettingsValidationRequest<string>>();
  return c.json<SettingsValidationResponse>(
    validateGitHubRemovalMessage(request),
    200
  );
});
