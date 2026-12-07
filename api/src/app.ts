import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { DUMMY_HASH, SESSION_TTL_MS, dbRateLimiter, hashPassword, hashToken, newSessionToken, rateLimiter, verifyPassword } from './auth.ts';
import type { Db } from './db.ts';
import type { Tmdb } from './tmdb.ts';

export interface User {
  id: string;
  username: string;
  displayName: string;
}

export interface AppDeps {
  db: Db;
  tmdb: Tmdb;
  /** Origins allowed to send state-changing requests besides the API's own (e.g. the Angular dev server). */
  allowedOrigins?: string[];
  /** Returns the client IP used for rate limiting. */
  clientIp?: (c: Context) => string;
}

type Env = { Variables: { user: User | null } };

const LISTS = new Set(['favorites', 'watchlist']);
const USERNAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{2,19}$/;
const PAGE_SIZE = 20;

const bad = (message: string, status: 400 | 401 | 403 | 404 | 409 | 429 = 400) => new HTTPException(status, { message });

function str(v: unknown, field: string, min: number, max: number): string {
  if (typeof v !== 'string') throw bad(`${field} is required`);
  const s = v.trim();
  if (s.length < min || s.length > max) throw bad(`${field} must be ${min}-${max} characters`);
  return s;
}

function int(v: unknown, field: string, min = 1, max = 2_147_483_647): number {
  const n = Number(v ?? NaN);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`Invalid ${field}`);
  return n;
}

const page = (c: Context) => int(c.req.query('page') ?? 1, 'page', 1, 500);

async function json(c: Context): Promise<Record<string, unknown>> {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw bad('Expected a JSON object');
  return body;
}

export function createApp({ db, tmdb, allowedOrigins = [], clientIp = () => 'local' }: AppDeps) {
  const app = new Hono<Env>();
  const authLimit = dbRateLimiter(db, 'auth', 10, 60_000);
  const accountLimit = dbRateLimiter(db, 'account', 20, 15 * 60_000); // per account, so many IPs can't brute-force one user
  const writeLimit = dbRateLimiter(db, 'write', 30, 60_000);
  const apiLimit = rateLimiter(300, 60_000);

  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https://image.tmdb.org'],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        frameSrc: ['https://www.youtube-nocookie.com'],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        objectSrc: ["'none'"],
      },
      // YouTube embeds refuse to play without a Referer.
      referrerPolicy: 'strict-origin-when-cross-origin',
      permissionsPolicy: { camera: [], microphone: [], geolocation: [] },
    }),
  );

  const api = new Hono<Env>();
  api.use(bodyLimit({ maxSize: 16 * 1024, onError: () => { throw bad('Request too large'); } }));
  // CSRF: every state-changing request must come from our own origin (plus SameSite=Lax cookies).
  api.use(async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      const origin = c.req.header('origin');
      if (!origin || (origin !== new URL(c.req.url).origin && !allowedOrigins.includes(origin))) throw bad('Cross-site request refused', 403);
    }
    await next();
  });
  api.use(async (c, next) => {
    if (!apiLimit(clientIp(c))) throw bad('Too many requests', 429);
    c.header('Cache-Control', 'no-store');
    const token = getCookie(c, '__Host-tm_session') ?? getCookie(c, 'tm_session');
    let user: User | null = null;
    if (token) {
      const [row] = await db.query<{ id: string; username: string; display_name: string }>(
        `select u.id, u.username, u.display_name from sessions s join users u on u.id = s.user_id
         where s.token_hash = $1 and s.expires_at > now()`,
        [hashToken(token)],
      );
      if (row) user = { id: String(row.id), username: row.username, displayName: row.display_name };
    }
    c.set('user', user);
    await next();
  });

  const me = (c: Context<Env>): User => {
    const u = c.get('user');
    if (!u) throw bad('Please sign in', 401);
    return u;
  };

  const cookieName = (c: Context) => (new URL(c.req.url).protocol === 'https:' ? '__Host-tm_session' : 'tm_session');

  async function startSession(c: Context, userId: string) {
    await db.query('delete from sessions where user_id = $1 and expires_at < now()', [userId]);
    const token = newSessionToken();
    await db.query('insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)', [
      hashToken(token), userId, new Date(Date.now() + SESSION_TTL_MS),
    ]);
    const secure = cookieName(c).startsWith('__Host-');
    setCookie(c, cookieName(c), token, {
      httpOnly: true, secure, sameSite: 'Lax', path: '/', maxAge: SESSION_TTL_MS / 1000,
    });
  }

  // ---------- health ----------
  api.get('/health', (c) => c.json({ ok: true }));

  // ---------- movies (public, proxied so the TMDB key stays on the server) ----------
  api.get('/movies/trending', async (c) => c.json(await tmdb.trending()));
  api.get('/movies/popular', async (c) => c.json(await tmdb.popular(page(c))));
  api.get('/movies/top-rated', async (c) => c.json(await tmdb.topRated(page(c))));
  api.get('/movies/search', async (c) => c.json(await tmdb.search(str(c.req.query('q'), 'q', 1, 100), page(c))));
  api.get('/movies/discover', async (c) => c.json(await tmdb.discover(int(c.req.query('genre'), 'genre'), page(c))));
  api.get('/movies/:id', async (c) => c.json(await tmdb.details(int(c.req.param('id'), 'id'))));
  api.get('/genres', async (c) => c.json(await tmdb.genres()));

  // ---------- auth ----------
  api.use('/auth/*', async (c, next) => {
    if (c.req.method !== 'GET' && !(await authLimit(clientIp(c)))) throw bad('Too many attempts, try again in a minute', 429);
    await next();
  });

  api.post('/auth/signup', async (c) => {
    const b = await json(c);
    const username = str(b.username, 'Username', 3, 20);
    if (!USERNAME_RE.test(username)) throw bad('Username: letters, digits and _ only, starting with a letter');
    const displayName = str(b.displayName, 'Name', 1, 50);
    if (typeof b.password !== 'string' || b.password.length < 10 || b.password.length > 128)
      throw bad('Password must be 10-128 characters');

    // usernames are public (they sign community posts), so saying one is taken reveals nothing new
    const taken = await db.query('select 1 from users where lower(username) = lower($1)', [username]);
    if (taken.length) throw bad('Username already taken', 409);

    const [row] = await db.query<{ id: string }>(
      'insert into users (username, display_name, password_hash) values ($1, $2, $3) returning id',
      [username, displayName, await hashPassword(b.password)],
    );
    await startSession(c, String(row.id));
    return c.json({ id: String(row.id), username, displayName }, 201);
  });

  api.post('/auth/login', async (c) => {
    const b = await json(c);
    const login = str(b.login, 'Username', 1, 20);
    if (!(await accountLimit(login.toLowerCase()))) throw bad('Too many attempts for this account, try again later', 429);
    const password = typeof b.password === 'string' ? b.password.slice(0, 128) : '';
    const [row] = await db.query<{ id: string; username: string; display_name: string; password_hash: string }>(
      'select id, username, display_name, password_hash from users where lower(username) = lower($1)',
      [login],
    );
    const ok = await verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
    if (!row || !ok) throw bad('Wrong username or password', 401);
    await startSession(c, String(row.id));
    return c.json({ id: String(row.id), username: row.username, displayName: row.display_name });
  });

  api.post('/auth/logout', async (c) => {
    const token = getCookie(c, '__Host-tm_session') ?? getCookie(c, 'tm_session');
    if (token) await db.query('delete from sessions where token_hash = $1', [hashToken(token)]);
    deleteCookie(c, cookieName(c), { path: '/', secure: cookieName(c).startsWith('__Host-') });
    return c.body(null, 204);
  });

  api.get('/auth/me', (c) => c.json(c.get('user'))); // null when signed out: not an error for visitors

  api.delete('/auth/me', async (c) => {
    const user = me(c);
    const b = await json(c);
    const [row] = await db.query<{ password_hash: string }>('select password_hash from users where id = $1', [user.id]);
    if (!row || !(await verifyPassword(String(b.password ?? '').slice(0, 128), row.password_hash)))
      throw bad('Wrong password', 403);
    await db.query('delete from users where id = $1', [user.id]); // cascades to sessions, lists, posts
    deleteCookie(c, cookieName(c), { path: '/', secure: cookieName(c).startsWith('__Host-') });
    return c.body(null, 204);
  });

  // ---------- library: favorites & watchlist ----------
  const listName = (c: Context) => {
    const l = c.req.param('list');
    if (!l || !LISTS.has(l)) throw bad('Unknown list', 404);
    return l;
  };

  api.get('/library', async (c) => {
    const rows = await db.query<{ list: string; movie_id: number }>(
      'select list, movie_id from library_items where user_id = $1', [me(c).id],
    );
    return c.json({
      favorites: rows.filter((r) => r.list === 'favorites').map((r) => r.movie_id),
      watchlist: rows.filter((r) => r.list === 'watchlist').map((r) => r.movie_id),
    });
  });

  api.get('/library/:list', async (c) => {
    const user = me(c);
    const list = listName(c);
    const p = page(c);
    const [{ total }] = await db.query<{ total: number }>(
      'select count(*)::int as total from library_items where user_id = $1 and list = $2', [user.id, list],
    );
    const rows = await db.query<{ movie_id: number }>(
      'select movie_id from library_items where user_id = $1 and list = $2 order by created_at desc limit $3 offset $4',
      [user.id, list, PAGE_SIZE, (p - 1) * PAGE_SIZE],
    );
    const movies = await tmdb.many(rows.map((r) => r.movie_id));
    return c.json({
      page: p,
      totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      results: rows.map((r) => movies.get(r.movie_id)).filter(Boolean),
    });
  });

  api.put('/library/:list/:movieId', async (c) => {
    const user = me(c);
    if (!(await writeLimit(user.id))) throw bad('Slow down a little', 429);
    const list = listName(c);
    const movieId = int(c.req.param('movieId'), 'movie');
    await tmdb.details(movieId); // 404s for movies TMDB doesn't know
    await db.query(
      'insert into library_items (user_id, list, movie_id) values ($1, $2, $3) on conflict do nothing', [user.id, list, movieId],
    );
    return c.body(null, 204);
  });

  api.delete('/library/:list/:movieId', async (c) => {
    await db.query('delete from library_items where user_id = $1 and list = $2 and movie_id = $3', [
      me(c).id, listName(c), int(c.req.param('movieId'), 'movie'),
    ]);
    return c.body(null, 204);
  });

  // ---------- community feed ----------
  api.get('/posts', async (c) => {
    const user = me(c);
    const before = c.req.query('before') ? int(c.req.query('before'), 'cursor') : null;
    const rows = await db.query<{
      id: string; movie_id: number; body: string; created_at: Date; edited_at: Date | null;
      user_id: string; username: string; display_name: string;
    }>(
      `select p.id, p.movie_id, p.body, p.created_at, p.edited_at, p.user_id, u.username, u.display_name
       from posts p join users u on u.id = p.user_id
       where ($1::bigint is null or p.id < $1) order by p.id desc limit $2`,
      [before, PAGE_SIZE + 1],
    );
    const pageRows = rows.slice(0, PAGE_SIZE);
    const movies = await tmdb.many([...new Set(pageRows.map((r) => r.movie_id))]);
    return c.json({
      posts: pageRows.map((r) => ({
        id: String(r.id),
        body: r.body,
        createdAt: new Date(r.created_at).toISOString(),
        editedAt: r.edited_at ? new Date(r.edited_at).toISOString() : null,
        author: { username: r.username, displayName: r.display_name },
        mine: String(r.user_id) === user.id,
        movie: movies.get(r.movie_id) ?? null,
      })),
      nextCursor: rows.length > PAGE_SIZE ? String(pageRows.at(-1)!.id) : null,
    });
  });

  api.post('/posts', async (c) => {
    const user = me(c);
    if (!(await writeLimit(user.id))) throw bad('Slow down a little', 429);
    const b = await json(c);
    const movieId = int(b.movieId, 'movie');
    const body = str(b.body, 'Message', 1, 1000);
    await tmdb.details(movieId);
    const [row] = await db.query<{ id: string }>(
      'insert into posts (user_id, movie_id, body) values ($1, $2, $3) returning id', [user.id, movieId, body],
    );
    return c.json({ id: String(row.id) }, 201);
  });

  api.patch('/posts/:id', async (c) => {
    const user = me(c);
    const body = str((await json(c)).body, 'Message', 1, 1000);
    const rows = await db.query(
      'update posts set body = $1, edited_at = now() where id = $2 and user_id = $3 returning id',
      [body, int(c.req.param('id'), 'post'), user.id],
    );
    if (!rows.length) throw bad('Post not found', 404);
    return c.body(null, 204);
  });

  api.delete('/posts/:id', async (c) => {
    const rows = await db.query('delete from posts where id = $1 and user_id = $2 returning id', [
      int(c.req.param('id'), 'post'), me(c).id,
    ]);
    if (!rows.length) throw bad('Post not found', 404);
    return c.body(null, 204);
  });

  api.notFound((c) => c.json({ error: 'Not found' }, 404));
  app.route('/api', api);

  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      // bodyLimit and our guards raise their own HTTPExceptions; give every error the same JSON shape
      return c.json({ error: err.message || 'Request refused' }, err.status);
    }
    console.error(err);
    return c.json({ error: 'Something went wrong' }, 500);
  });

  return app;
}
