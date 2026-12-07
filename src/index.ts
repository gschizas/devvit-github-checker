import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createServer, getServerPort } from '@devvit/web/server';
import { settingsRoutes } from './routes/settings.js';
import { triggers } from './routes/triggers.js';

// Root app for all HTTP endpoints served by the Devvit Web server bundle.
const app = new Hono();
// Internal sub-router groups Devvit internal endpoints (triggers/settings).
const internal = new Hono();

internal.route('/triggers', triggers);
internal.route('/settings', settingsRoutes);

app.route('/internal', internal);

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});
