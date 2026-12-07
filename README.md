<p align="center">
  <img src="docs/logo.png" alt="TopMovies logo" width="96" height="96">
</p>

<h1 align="center">TopMovies</h1>

<p align="center">
  Find movies, keep a watchlist, and tell your friends what to watch next.<br>
  Angular 22 · TypeScript API (Hono) · Postgres · TMDB data
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-e50914"></a>
  <img alt="Node 22.18+" src="https://img.shields.io/badge/node-%E2%89%A522.18-333">
</p>

TopMovies started as a university project in 2023. This is a rewrite of it with a newer stack and a real backend.

## Demo

<p align="center">
  <img src="docs/demo/demo.gif" width="720" alt="TopMovies demo: poster wall, search, movie page, favorites, watchlist and community feed">
</p>

The GIF runs at double speed. The real-time video is [`docs/demo/demo.mp4`](docs/demo/demo.mp4) (1:33) and goes through most of the app: the trending rail, sign-up, search, a movie page, adding to favorites and the watchlist, writing and editing a recommendation, top rated, genres, the account page and the phone layout.

## What it does

The home page has a slowly moving wall of posters, a "Trending this week" row that scrolls by itself and a long grid of popular movies. The row stops while you hover or touch it, and there's a button to pause it for good. You can also browse the all-time top rated list, pick one of 19 genres or search by title.

Each movie has its own page with the backdrop, plot, runtime, genres, rating and the official trailer. Trailers play from YouTube in privacy-enhanced mode. Below the buttons you can see where to stream, rent or buy the movie in your country (Italy by default, set `WATCH_REGION` to change it). That list comes from JustWatch through TMDB.

With an account you can save movies to favorites or a watchlist from any poster, and recommend a movie to other users with a short message, which you can edit or delete later. Accounts only need a name, a username and a password. There's no email field, so the app never stores one. You can delete your account at any time, and everything in it goes too.

The header, search bars, mobile menu and sign-in panel use a frosted glass look. If your system is set to reduce transparency, they turn solid. The app works with a keyboard and a screen reader, respects "reduce motion" and fits phones down to 360 px.

## Quick start

You need Node.js 22.18 or newer and a free TMDB API key ([get one here](https://www.themoviedb.org/settings/api)). You don't need to install a database: the app uses an embedded Postgres ([PGlite](https://pglite.dev)) saved in `./data`.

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

The browser only talks to `/api`. The API calls TMDB with a key that never leaves the server and caches the answers for an hour (lists) or a day (movie details). The database stores movie IDs and nothing else from TMDB, because TMDB's terms don't allow keeping their data for more than six months. Titles and posters are fetched again when needed.

The whole database layer is `api/src/db.ts`. If `DATABASE_URL` starts with `postgres://`, it connects with the [`postgres`](https://github.com/porsager/postgres) driver; otherwise it opens PGlite in that folder. The SQL is the same in both cases.

## Running it on Vercel and Supabase

The app runs locally by default, but the code doesn't depend on that. [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) has the steps: create a Supabase project, run `npm run db:migrate` against it, add a three-line Vercel entry file and set three environment variables.

## Security

Passwords are hashed with scrypt using OWASP's recommended settings. A failed login takes the same time whether or not the username exists, so it can't be used to find accounts.

A session is a random 256-bit token in an `HttpOnly`, `SameSite=Lax` cookie, which also gets `Secure` and the `__Host-` prefix over HTTPS. The database keeps only the token's SHA-256 hash.

The API refuses any write that doesn't come from the app's own origin, which blocks cross-site request forgery, and it rejects JSON bodies over 16 KB. Queries are parameterized and the server validates every input. Sign-in is rate limited per IP and per account, and sign-up and writes have their own limits. These counters live in the database, so they still work with several server instances. The whole API also has a per-IP limit.

The Content Security Policy is strict: no third-party scripts, fonts served from the app itself, and the page can't be framed by other sites. Every table has Row Level Security on, so a Supabase anon key can't read them through Supabase's REST API. The server only listens on `127.0.0.1` unless you change `HOST`.

If you find a problem, please follow [SECURITY.md](SECURITY.md).

## Credits and legal

<img src="web/public/tmdb-logo.svg" alt="TMDB" height="12">

This product uses the TMDB API but is not endorsed or certified by TMDB. Movie data and images come from [The Movie Database (TMDB)](https://www.themoviedb.org) and belong to their owners. TMDB's free API is for non-commercial use only; using TopMovies commercially needs a separate agreement with TMDB.

Streaming availability is provided by JustWatch through TMDB. Trailers are YouTube embeds and fall under [YouTube's Terms of Service](https://www.youtube.com/t/terms). The Bebas Neue and Inter typefaces are licensed under the SIL Open Font License. The logo and icons are my own.

The code is released under the [MIT License](LICENSE).
