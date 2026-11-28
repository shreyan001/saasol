import { serve } from '@hono/node-server';
import { app } from './app.js';

const port = Number(process.env.PORT ?? 8788);

console.log(`[sassol-api] Starting on port ${port}...`);

serve(
  {
    fetch: app.fetch,
    port,
  },
  (info) => {
    console.log(`[sassol-api] Listening at http://localhost:${info.port}`);
  }
);
