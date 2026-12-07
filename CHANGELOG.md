# Changelog

## 1.0.0 (2026-12-07)

A full rewrite of the 2023 university project.

### Added
- Poster-wall hero, a trending rail that scrolls by itself (with pause), endless popular grid.
- Movie pages with backdrop, details and official trailer.
- Community feed redesign: recommend a movie in your own words; edit and delete your posts.
- Username-only accounts (no email stored); account deletion.
- Original logo and icon set; self-hosted Bebas Neue (display) and Inter (text).
- Frosted glass header, search, mobile menu and sign-in panel, with an opaque fallback for reduced transparency.
- Sign-up and sign-in on a poster mosaic, with per-field validation, a show-password toggle and server errors shown under the right field.
- TMDB attribution as required by the TMDB API terms.
- Automated tests for the API and the web app; Playwright demo recording.
- MIT license, security policy, deployment guide for Vercel + Supabase.

### Changed
- Angular 17 → 22 (standalone components, signals, zoneless).
- PHP + MySQL → TypeScript API (Hono) on Postgres; embedded PGlite locally, any Postgres in production.
- Whole interface in English.
- Trailers come from TMDB's video data; the YouTube Data API key is gone.
- The database stores TMDB movie IDs only.

### Security
- Real authentication: scrypt password hashes, HttpOnly session cookies. The old app trusted a username sent in the URL.
- All SQL parameterized (the old queries were injectable).
- API keys moved out of the source code into `.env`.
- CSRF origin check, rate limits, Content-Security-Policy, input validation, Row Level Security.
