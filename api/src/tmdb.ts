import { HTTPException } from 'hono/http-exception';

export interface Movie {
  id: number;
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string | null;
  voteAverage: number;
}

export interface MovieDetails extends Movie {
  tagline: string | null;
  runtime: number | null;
  genres: string[];
  trailerKey: string | null;
  /** Where to stream, rent or buy it in the configured region (data from JustWatch); null if nowhere. */
  watch: WatchProviders | null;
}

export interface Provider {
  id: number;
  name: string;
  logoPath: string;
}

export interface WatchProviders {
  region: string;
  link: string;
  stream: Provider[];
  rent: Provider[];
  buy: Provider[];
}

export interface MoviePage {
  page: number;
  totalPages: number;
  results: Movie[];
}

export interface Genre {
  id: number;
  name: string;
}

type Raw = Record<string, any>;

const LIST_TTL = 60 * 60 * 1000; // 1 h
const DETAIL_TTL = 24 * 60 * 60 * 1000; // 24 h, far below TMDB's 6-month caching limit
const MAX_CACHE = 1000;
const TMDB_MAX_PAGE = 500; // TMDB refuses page > 500

export function toMovie(m: Raw): Movie {
  return {
    id: m.id,
    title: m.title ?? '',
    overview: m.overview ?? '',
    posterPath: m.poster_path ?? null,
    backdropPath: m.backdrop_path ?? null,
    releaseDate: m.release_date || null,
    voteAverage: Math.round((m.vote_average ?? 0) * 10) / 10,
  };
}

function pickTrailer(videos: Raw[] = []): string | null {
  const yt = videos.filter((v) => v.site === 'YouTube' && /^[\w-]{11}$/.test(v.key));
  const best =
    yt.find((v) => v.type === 'Trailer' && v.official) ?? yt.find((v) => v.type === 'Trailer') ?? yt.find((v) => v.type === 'Teaser');
  return best?.key ?? null;
}

function pickProviders(all: Raw | undefined, region: string): WatchProviders | null {
  const r = all?.results?.[region];
  if (!r) return null;
  const map = (list: Raw[] = []): Provider[] =>
    list.filter((p) => p.logo_path).map((p) => ({ id: p.provider_id, name: p.provider_name, logoPath: p.logo_path }));
  const stream = map([...(r.flatrate ?? []), ...(r.free ?? []), ...(r.ads ?? [])]).filter((p, i, a) => a.findIndex((q) => q.id === p.id) === i);
  const out = { region, stream, rent: map(r.rent), buy: map(r.buy) };
  if (!stream.length && !out.rent.length && !out.buy.length) return null;
  // only ever link to TMDB's own watch page
  const link = typeof r.link === 'string' && r.link.startsWith('https://www.themoviedb.org/') ? r.link : `https://www.themoviedb.org/movie/${all!.id}/watch?locale=${region}`;
  return { ...out, link };
}

/**
 * Server-side TMDB client: the key never reaches the browser.
 * Accepts either a v3 API key or a v4 "API Read Access Token" (a JWT, sent as a Bearer header).
 */
export function createTmdb(apiKey: string, fetchImpl: typeof fetch = fetch, watchRegion = 'IT') {
  const isBearer = apiKey.startsWith('eyJ');
  const cache = new Map<string, { expires: number; data: unknown }>();

  async function get<T>(path: string, params: Record<string, string | number> = {}, ttl = LIST_TTL): Promise<T> {
    const url = new URL(`https://api.themoviedb.org/3${path}`);
    url.searchParams.set('language', 'en-US');
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    const cacheKey = url.toString();
    const hit = cache.get(cacheKey);
    if (hit && hit.expires > Date.now()) return hit.data as T;

    if (!isBearer) url.searchParams.set('api_key', apiKey);
    const res = await fetchImpl(url, {
      headers: { accept: 'application/json', ...(isBearer ? { authorization: `Bearer ${apiKey}` } : {}) },
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 404) throw new HTTPException(404, { message: 'Movie not found' });
    if (!res.ok) throw new HTTPException(502, { message: 'Movie service unavailable' });
    const data = (await res.json()) as T;

    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
    cache.set(cacheKey, { expires: Date.now() + ttl, data });
    return data;
  }

  async function list(path: string, params: Record<string, string | number> = {}): Promise<MoviePage> {
    const data = await get<Raw>(path, params);
    return {
      page: data.page ?? 1,
      totalPages: Math.min(data.total_pages ?? 1, TMDB_MAX_PAGE),
      results: (data.results ?? []).filter((m: Raw) => m.poster_path && m.title).map(toMovie),
    };
  }

  async function details(id: number): Promise<MovieDetails> {
    const m = await get<Raw>(`/movie/${id}`, { append_to_response: 'videos,watch/providers' }, DETAIL_TTL);
    return {
      ...toMovie(m),
      tagline: m.tagline || null,
      runtime: m.runtime || null,
      genres: (m.genres ?? []).map((g: Raw) => g.name),
      trailerKey: pickTrailer(m.videos?.results),
      watch: pickProviders({ id: m.id, ...m['watch/providers'] }, watchRegion),
    };
  }

  return {
    trending: () => list('/trending/movie/week'),
    popular: (page: number) => list('/movie/popular', { page }),
    topRated: (page: number) => list('/movie/top_rated', { page }),
    search: (query: string, page: number) => list('/search/movie', { query, page, include_adult: 'false' }),
    discover: (genre: number, page: number) =>
      list('/discover/movie', { with_genres: genre, page, sort_by: 'popularity.desc', include_adult: 'false' }),
    async genres(): Promise<Genre[]> {
      const data = await get<Raw>('/genre/movie/list', {}, DETAIL_TTL);
      return (data.genres ?? []).map((g: Raw) => ({ id: g.id, name: g.name }));
    },
    details,
    /** Details for many IDs; IDs TMDB no longer knows are dropped. */
    async many(ids: number[]): Promise<Map<number, Movie>> {
      const out = new Map<number, Movie>();
      const settled = await Promise.allSettled(ids.map(details));
      settled.forEach((r, i) => {
        if (r.status === 'fulfilled') out.set(ids[i], r.value);
        else if (!(r.reason instanceof HTTPException && r.reason.status === 404)) throw r.reason;
      });
      return out;
    },
  };
}

export type Tmdb = ReturnType<typeof createTmdb>;
