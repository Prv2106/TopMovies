// Node entry point: runs migrations, serves the API and the built Angular app on one origin.
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { serveStatic } from '@hono/node-server/serve-static';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { migrate, openDb } from './db.ts';
import { createTmdb } from './tmdb.ts';

const env = process.env;
if (!env.TMDB_API_KEY) {
  console.error('TMDB_API_KEY is missing. Copy .env.example to .env and add your key (https://www.themoviedb.org/settings/api).');
  process.exit(1);
}

const dataDir = fileURLToPath(new URL('../../data/pglite', import.meta.url));
const db = await openDb(env.DATABASE_URL || dataDir);
const applied = await migrate(db);
if (applied.length) console.log(`Applied migrations: ${applied.join(', ')}`);

const app = createApp({
  db,
  tmdb: createTmdb(env.TMDB_API_KEY, fetch, /^[A-Z]{2}$/.test(env.WATCH_REGION ?? '') ? env.WATCH_REGION : 'IT'),
  allowedOrigins: (env.ALLOWED_ORIGINS ?? 'http://localhost:4200').split(',').map((s) => s.trim()).filter(Boolean),
  // last X-Forwarded-For entry: the one our proxy added; earlier entries are whatever the client sent
  clientIp: (c) =>
    (env.TRUST_PROXY === 'true' && c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim()) || getConnInfo(c).remote.address || 'unknown',
});

const webRoot = fileURLToPath(new URL('../../web/dist/web/browser/', import.meta.url));
if (existsSync(webRoot)) {
  app.use('/*', serveStatic({
    root: webRoot,
    onFound: (path, c) => {
      // hashed bundles never change; index.html must always be revalidated
      c.header('Cache-Control', path.endsWith('.html') ? 'no-cache' : 'public, max-age=31536000, immutable');
    },
  }));
  // SPA fallback: unknown non-API routes get index.html so Angular's router can handle them
  app.get('*', serveStatic({ root: webRoot, path: 'index.html' }));
} else {
  console.warn('web/dist not found: run `npm run build` to serve the UI from this server (API still works).');
}

const port = Number(env.PORT ?? 3000);
const hostname = env.HOST ?? '127.0.0.1'; // local only by default
const server = serve({ fetch: app.fetch, port, hostname }, () => console.log(`TopMovies running at http://localhost:${port}`));

for (const sig of ['SIGINT', 'SIGTERM'] as const)
  process.on(sig, () => server.close(async () => { await db.close(); process.exit(0); }));
