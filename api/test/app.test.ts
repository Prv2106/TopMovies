import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.ts';
import { migrate, openDb, type Db } from '../src/db.ts';
import { createTmdb } from '../src/tmdb.ts';

const ORIGIN = 'http://localhost';
const movie = (id: number) => ({
  id, title: `Movie ${id}`, overview: 'x', poster_path: `/p${id}.jpg`, backdrop_path: null, release_date: '2020-01-01', vote_average: 7.456,
});

// Fake TMDB: known movies are 1..99; everything else 404s. Records URLs to check the key handling.
const seen: string[] = [];
const fakeFetch = (async (input: URL | string) => {
  const url = new URL(String(input));
  seen.push(url.toString());
  const m = url.pathname.match(/\/movie\/(\d+)$/);
  if (m) {
    const id = Number(m[1]);
    if (id > 99) return new Response('{}', { status: 404 });
    return Response.json({ ...movie(id), genres: [{ id: 1, name: 'Drama' }], videos: { results: [{ site: 'YouTube', type: 'Trailer', official: true, key: 'dQw4w9WgXcQ' }] },
      'watch/providers': { results: { IT: { link: 'https://evil.example/x', flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/n.jpg' }], rent: [{ provider_id: 2, provider_name: 'Apple TV', logo_path: null }] } } } });
  }
  return Response.json({ page: 1, total_pages: 900, results: [movie(1), movie(2), { ...movie(3), poster_path: null }] });
}) as typeof fetch;

let db: Db;
let app: ReturnType<typeof createApp>;
before(async () => {
  db = await openDb('memory://');
  await migrate(db);
  app = createApp({ db, tmdb: createTmdb('test-key', fakeFetch), clientIp: (c) => c.req.header('x-test-ip') ?? 'local' });
});
after(() => db.close());

function client() {
  let cookie = '';
  const ip = crypto.randomUUID(); // own rate-limit bucket per simulated user
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.request(`${ORIGIN}${path}`, {
      method,
      headers: { origin: ORIGIN, 'x-test-ip': ip, 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, res };
  };
}

const signup = (call: ReturnType<typeof client>, username: string) =>
  call('POST', '/api/auth/signup', { username, displayName: username, password: 'correct horse battery' });

test('migrations are idempotent', async () => {
  assert.deepEqual(await migrate(db), []);
});

test('movie lists hide entries without posters, cap pages and never leak the key', async () => {
  const { status, body, res } = await client()('GET', '/api/movies/popular?page=2');
  assert.equal(status, 200);
  assert.deepEqual(body.results.map((m: { id: number }) => m.id), [1, 2]);
  assert.equal(body.totalPages, 500);
  assert.equal(body.results[0].voteAverage, 7.5);
  assert.ok(!JSON.stringify(body).includes('test-key'));
  assert.match(res.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);
});

test('movie details expose the trailer key', async () => {
  const { body } = await client()('GET', '/api/movies/5');
  assert.equal(body.trailerKey, 'dQw4w9WgXcQ');
  assert.deepEqual(body.genres, ['Drama']);
  assert.deepEqual(body.watch.stream, [{ id: 8, name: 'Netflix', logoPath: '/n.jpg' }]);
  assert.deepEqual(body.watch.rent, [], 'providers without a logo are dropped');
  assert.equal(body.watch.link, 'https://www.themoviedb.org/movie/5/watch?locale=IT', 'never links off TMDB');
});

test('input validation rejects bad ids and pages', async () => {
  const call = client();
  assert.equal((await call('GET', '/api/movies/abc')).status, 400);
  assert.equal((await call('GET', '/api/movies/popular?page=501')).status, 400);
  assert.equal((await call('GET', '/api/movies/search')).status, 400);
  assert.equal((await call('GET', '/api/movies/500')).status, 404);
});

test('signup, session cookie, login, logout', async () => {
  const call = client();
  const s = await signup(call, 'alice');
  assert.equal(s.status, 201);
  const cookie = s.res.headers.get('set-cookie') ?? '';
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  assert.equal((await call('GET', '/api/auth/me')).body.username, 'alice');

  assert.equal((await signup(client(), 'ALICE')).status, 409, 'usernames are case-insensitive');

  const [row] = await db.query<{ password_hash: string }>("select password_hash from users where username = 'alice'");
  assert.match(row.password_hash, /^scrypt\$/);

  assert.equal((await call('POST', '/api/auth/logout')).status, 204);
  assert.equal((await call('GET', '/api/auth/me')).body, null);

  assert.equal((await call('POST', '/api/auth/login', { login: 'alice', password: 'nope-nope-nope' })).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { login: 'ghost', password: 'nope-nope-nope' })).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { login: 'Alice', password: 'correct horse battery' })).status, 200);
  const [cols] = await db.query<{ n: number }>("select count(*)::int as n from information_schema.columns where table_name = 'users' and column_name = 'email'");
  assert.equal(cols.n, 0, 'no email is stored');
  assert.equal((await call('GET', '/api/auth/me')).body.username, 'alice');
});

test('signup validation', async () => {
  const call = client();
  const base = { username: 'bob_1', displayName: 'Bob', password: 'long enough pw' };
  assert.equal((await call('POST', '/api/auth/signup', { ...base, password: 'short' })).status, 400);
  assert.equal((await call('POST', '/api/auth/signup', { ...base, username: "x' or 1=1--" })).status, 400);
});

test('cross-site requests are refused (CSRF)', async () => {
  const call = client();
  await signup(call, 'carol');
  assert.equal((await call('PUT', '/api/library/favorites/1', undefined, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('POST', '/api/posts', { movieId: 1, body: 'x' }, { origin: '' })).status, 403);
});

test('library is private per user', async () => {
  const a = client();
  const b = client();
  await signup(a, 'dave');
  await signup(b, 'erin');
  assert.equal((await a('PUT', '/api/library/favorites/7')).status, 204);
  assert.equal((await a('PUT', '/api/library/favorites/7')).status, 204, 'idempotent');
  assert.equal((await a('PUT', '/api/library/watchlist/8')).status, 204);
  assert.equal((await a('PUT', '/api/library/favorites/500')).status, 404, 'unknown TMDB id');
  assert.equal((await a('PUT', '/api/library/secret/1')).status, 404);

  assert.deepEqual((await a('GET', '/api/library')).body, { favorites: [7], watchlist: [8] });
  assert.deepEqual((await b('GET', '/api/library')).body, { favorites: [], watchlist: [] });
  const fav = await a('GET', '/api/library/favorites');
  assert.equal(fav.body.results[0].title, 'Movie 7');

  assert.equal((await a('DELETE', '/api/library/favorites/7')).status, 204);
  assert.deepEqual((await a('GET', '/api/library')).body.favorites, []);
  assert.equal((await client()('GET', '/api/library')).status, 401);
});

test('posts: only the author can edit or delete', async () => {
  const a = client();
  const b = client();
  await signup(a, 'frank');
  await signup(b, 'grace');
  const created = await a('POST', '/api/posts', { movieId: 3, body: 'Watch this <script>alert(1)</script>' });
  assert.equal(created.status, 201);
  const id = created.body.id;

  const feed = await b('GET', '/api/posts');
  const post = feed.body.posts.find((p: { id: string }) => p.id === id);
  assert.equal(post.mine, false);
  assert.equal(post.movie.title, 'Movie 3');
  assert.equal(post.body, 'Watch this <script>alert(1)</script>', 'stored as text; Angular escapes on render');

  assert.equal((await b('PATCH', `/api/posts/${id}`, { body: 'hacked' })).status, 404);
  assert.equal((await b('DELETE', `/api/posts/${id}`)).status, 404);
  assert.equal((await a('PATCH', `/api/posts/${id}`, { body: 'Edited' })).status, 204);
  assert.ok((await a('GET', '/api/posts')).body.posts.find((p: { id: string }) => p.id === id).editedAt);
  assert.equal((await a('POST', '/api/posts', { movieId: 3, body: '' })).status, 400);
  assert.equal((await a('POST', '/api/posts', { movieId: 3, body: 'x'.repeat(1001) })).status, 400);
  assert.equal((await a('DELETE', `/api/posts/${id}`)).status, 204);
});

test('account deletion needs the password and removes everything', async () => {
  const a = client();
  await signup(a, 'heidi');
  await a('PUT', '/api/library/favorites/1');
  assert.equal((await a('DELETE', '/api/auth/me', { password: 'wrong password' })).status, 403);
  assert.equal((await a('DELETE', '/api/auth/me', { password: 'correct horse battery' })).status, 204);
  assert.equal((await a('GET', '/api/auth/me')).body, null);
  assert.equal((await db.query("select 1 from users where username = 'heidi'")).length, 0);
});

test('one account is rate limited across IPs', async () => {
  let last = 0;
  for (let i = 0; i < 22; i++) last = (await client()('POST', '/api/auth/login', { login: 'Target', password: 'guess-' + i })).status;
  assert.equal(last, 429);
});

test('login is rate limited', async () => {
  const call = client();
  let last = 0;
  for (let i = 0; i < 12; i++) last = (await call('POST', '/api/auth/login', { login: 'x', password: 'y' })).status;
  assert.equal(last, 429);
});

test('rate limits are shared by every server instance', async () => {
  // a second app on the same database stands in for another process or serverless instance
  const other = createApp({ db, tmdb: createTmdb('test-key', fakeFetch), clientIp: () => 'shared-ip' });
  const login = (a: typeof app) => a.request('/api/auth/login', {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify({ login: 'nobody', password: 'x' }),
  });
  const mine = createApp({ db, tmdb: createTmdb('test-key', fakeFetch), clientIp: () => 'shared-ip' });
  for (let i = 0; i < 5; i++) await login(mine);
  for (let i = 0; i < 5; i++) await login(other);
  assert.equal((await login(other)).status, 429);
});
