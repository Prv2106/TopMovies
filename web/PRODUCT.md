# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- Recruiters and developers viewing it as the author's portfolio piece: they judge craft in a few minutes of browsing.
- The author and their partner using it for real: shared picks, favorites and a watchlist.
- Later, possibly the public: the codebase is the base for an open version.

## Product Purpose
Discover movies (trending, popular, top rated, by genre, search), watch trailers, keep a personal library (favorites, watchlist) and recommend movies to other users with a personal note.

## Positioning
The community feed: people recommend a movie with their own words. Discovery and the library feed into it ("share" from any movie).

## Capabilities and Constraints
- Movie data and images come from TMDB; trailers are YouTube embeds (youtube-nocookie).
- TMDB terms: non-commercial use; attribution notice + TMDB logo, less prominent than our own logo; no caching of TMDB data longer than 6 months (DB stores movie IDs only).
- Runs locally for now (embedded Postgres); designed to move to Vercel + Supabase.
- English only.

## Brand Commitments
- Name: TopMovies.
- Keep the original style, modernized: black ground, white text, red `#E50914` accent, Bebas Neue for display and Inter for text, pill-shaped buttons. Background imagery can change; the community feed's look is fully open.

## Evidence on Hand
No real users, testimonials or metrics. Do not invent any.

## Product Principles
- The movie is the hero: posters and backdrops carry the page, chrome stays quiet.
- Sharing a pick is always one step away from any movie.
- Honest about data: credit TMDB, never imply endorsement.

## Accessibility & Inclusion
WCAG 2.2 AA: keyboard reachable, visible focus, 4.5:1 text contrast, respects prefers-reduced-motion.
