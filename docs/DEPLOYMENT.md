# Deploying to Vercel + Supabase

TopMovies runs locally by default. These steps move it online without changing application code.

## 1. Database: Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Copy the connection string: **Project Settings → Database → Connection string → Transaction pooler** (port `6543`).
3. Apply the schema from your machine:

   ```bash
   DATABASE_URL="postgres://postgres.xxxx:PASSWORD@aws-0-eu-central-1.pooler.supabase.com:6543/postgres" npm run db:migrate
   ```

Row Level Security is already enabled on every table with no policies, so Supabase's public REST API cannot read them. The API server connects as the table owner and is unaffected. Don't add policies unless you also move auth to Supabase Auth.

## 2. Hosting: Vercel

Vercel serves `web/dist/web/browser` as static files and runs the API as a function on the same domain, so cookies and the CSRF check work unchanged.

Create `api/vercel.ts`:

```ts
import { createApp } from './src/app.ts';
import { openDb } from './src/db.ts';
import { createTmdb } from './src/tmdb.ts';

export default createApp({
  db: await openDb(process.env.DATABASE_URL!),
  tmdb: createTmdb(process.env.TMDB_API_KEY!),
  clientIp: (c) => c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim() ?? 'unknown',
});
```

And `vercel.json` at the repo root:

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "web/dist/web/browser",
  "rewrites": [
    { "source": "/api/(.*)", "destination": "/api/vercel" },
    { "source": "/((?!api/).*)", "destination": "/index.html" }
  ]
}
```

Environment variables in the Vercel project:

| Name | Value |
| --- | --- |
| `TMDB_API_KEY` | your TMDB key |
| `WATCH_REGION` | optional, two-letter country for "Where to watch" (default `IT`) |
| `DATABASE_URL` | the Supabase pooler URL |

Static files on Vercel don't pass through the API, so copy the security headers from `secureHeaders(...)` in `api/src/app.ts` into a `headers` block of `vercel.json`.

## 3. Before going public

- **Rate limits** for sign-in, sign-up and writes are stored in Postgres (`rate_limits` table), so every serverless instance shares them. Only the general per-IP request budget is in memory; Vercel's own DDoS protection covers that layer.
- **TMDB terms:** the free API is non-commercial. Ads, paid features or any revenue need a commercial agreement with TMDB.
- **Privacy:** if real people sign up, publish a short privacy notice (what you store: username, name, password hash, lists, posts; how to delete: Account → Delete account).
