<p align="center">
  <img src="docs/logo.png" alt="TopMovies logo" width="96" height="96">
</p>

<h1 align="center">TopMovies</h1>

<p align="center">
  Discover movies, keep a watchlist, and recommend what your friends should see next.<br>
  Angular 22 · TypeScript API (Hono) · Postgres · TMDB data
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-e50914"></a>
  <img alt="Node 22.18+" src="https://img.shields.io/badge/node-%E2%89%A522.18-333">
</p>

## Demo

<p align="center">
  <img src="docs/demo/demo.gif" width="720" alt="TopMovies demo: poster wall, search, movie page, favorites, watchlist and community feed">
</p>

The GIF plays at double speed. The full-quality video, in real time, is in [`docs/demo/demo.mp4`](docs/demo/demo.mp4) (1:33). It shows the self-scrolling trending rail, sign-up, search, a movie page, favorites and watchlist, posting and editing a recommendation, top rated, genres, your lists, the account page and the mobile layout.

## Features

- **Discover:** a drifting wall of posters, a "trending this week" rail that glides on its own (hover, focus or touch pauses it, and a Pause button stops it) and an endless popular grid.
- **Browse:** top rated of all time, 19 genres, title search.
- **Movie pages:** backdrop, synopsis, runtime, genres, rating, and the official trailer (YouTube, privacy-enhanced mode).
- **Your library:** favorites and a watchlist, one tap from any poster.
- **Community picks:** recommend a movie in your own words; edit or delete your posts.
- **Accounts:** sign up, sign in with your username (no email collected), sign out, delete your account and everything in it. The form checks each field as you leave it and puts server errors, like a taken username, under the field they belong to.
- Frosted "liquid glass" on the header, search bars, mobile menu and sign-in panel; solid surfaces when the system asks for reduced transparency.
- Keyboard-friendly, screen-reader labels, honors "reduce motion", works from 360 px phones up.

## Quick start

You need **Node.js 22.18 or newer** and a free **TMDB API key** ([get one here](https://www.themoviedb.org/settings/api)). Nothing else: the database is an embedded Postgres ([PGlite](https://pglite.dev)) stored in `./data`.

```bash
git clone https://github.com/Prv2106/TopMovies.git
cd TopMovies
npm install
cp .env.example .env        # then paste your key into TMDB_API_KEY
npm run build
npm start                   # http://localhost:3000
```

For development with live reload (API on :3000, Angular on :4200 with a proxy):

```bash
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | API with `--watch` + Angular dev server on http://localhost:4200 |
| `npm run build` | Production build of the web app into `web/dist` |
| `npm start` | One server on http://localhost:3000 serving API + built web app |
| `npm test` | API tests (Node test runner, in-memory Postgres) + web tests (Vitest) |
| `npm run typecheck` | Type-checks the API |
| `npm run db:migrate` | Applies `api/migrations/*.sql` to `DATABASE_URL` (or the local DB) |
| `npm run demo` | Re-records `docs/demo/demo.webm` with Playwright (needs a build) |

## How it works

```
web/   Angular 22 (standalone components, signals, zoneless)
api/   Hono on Node: auth, library, community feed, TMDB proxy
  migrations/   plain SQL, runs on PGlite locally and on any Postgres
data/  local database (git-ignored)
```

The browser only ever talks to `/api`. The API calls TMDB with the key kept server-side, caches responses (1 h for lists, 24 h for details), and stores **only movie IDs** in the database. Titles and posters are fetched fresh, as TMDB's terms forbid keeping their data for more than six months.

`api/src/db.ts` is the whole database layer: if `DATABASE_URL` starts with `postgres://` it uses the [`postgres`](https://github.com/porsager/postgres) driver, otherwise it opens PGlite in that folder. The SQL is the same either way.

## Moving to Vercel + Supabase

Nothing in the code is tied to running locally. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): create a Supabase project, run `npm run db:migrate` against it, add a 3-line Vercel entry, set three environment variables.

## Security

- Passwords hashed with scrypt (OWASP parameters); login takes the same time whether or not the user exists.
- Sessions are random 256-bit tokens in `HttpOnly`, `SameSite=Lax` cookies (`Secure` + `__Host-` prefix over HTTPS); only their SHA-256 is stored.
- Every write must come from the app's own origin (CSRF); JSON bodies capped at 16 KB.
- Every query is parameterized; every input validated on the server.
- Rate limits on sign-in (per IP and per account), sign-up, writes and the whole API.
- Strict Content-Security-Policy, `frame-ancestors 'none'`, no third-party scripts, fonts self-hosted.
- Row Level Security enabled on every table, so a Supabase anon key can't read them through the REST API.
- The server listens on `127.0.0.1` only unless you change `HOST`.

Found a problem? See [SECURITY.md](SECURITY.md).

## Credits and legal

<img src="web/public/tmdb-logo.svg" alt="TMDB" height="12">

This product uses the TMDB API but is not endorsed or certified by TMDB. Movie data and images are provided by [The Movie Database (TMDB)](https://www.themoviedb.org) and belong to their respective owners. TMDB's free API is for **non-commercial use**; a commercial version needs a separate agreement with TMDB.

Trailers are embedded from YouTube and subject to [YouTube's Terms of Service](https://www.youtube.com/t/terms). The Bebas Neue and Inter typefaces are under the SIL Open Font License. Logo and icons are original artwork.

The code is released under the [MIT License](LICENSE).
