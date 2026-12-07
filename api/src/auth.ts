import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Db } from './db.ts';

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;

// OWASP-recommended scrypt parameters (N=2^15, r=8, p=3): same strength as N=2^17/p=1 at 32 MiB instead of 128 MiB per hash,
// so a burst of logins can't exhaust memory. Parameters are stored in each hash, so they can be raised later.
const N = 2 ** 15, R = 8, P = 3, KEYLEN = 32;
const OPTS = { N, r: R, p: P, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, KEYLEN, OPTS);
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, salt, hash] = stored.split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const actual = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length, {
    N: Number(n), r: Number(r), p: Number(p), maxmem: 256 * Number(n) * Number(r), // scrypt needs ~128·N·r bytes
  });
  return timingSafeEqual(actual, expected);
}

/** Used when the user doesn't exist, so login takes the same time either way (no username probing). */
export const DUMMY_HASH = await hashPassword(randomBytes(16).toString('hex'));

export const newSessionToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** Fixed-window limiter shared by every server process through the database. Used for anything an attacker would brute-force. */
export function dbRateLimiter(db: Db, name: string, limit: number, windowMs: number) {
  return async (key: string): Promise<boolean> => {
    if (Math.random() < 0.01) await db.query('delete from rate_limits where reset_at < now()');
    const [row] = await db.query<{ count: number }>(
      `insert into rate_limits (key, count, reset_at) values ($1, 1, now() + $2 * interval '1 millisecond')
       on conflict (key) do update set
         count    = case when rate_limits.reset_at < now() then 1 else rate_limits.count + 1 end,
         reset_at = case when rate_limits.reset_at < now() then excluded.reset_at else rate_limits.reset_at end
       returning count`,
      [`${name}:${key}`, windowMs],
    );
    return row.count <= limit;
  };
}

/** Per-process limiter for the general request budget: only dampens floods, nothing secret depends on it. */
export function rateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (key: string): boolean => {
    const now = Date.now();
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    const h = hits.get(key);
    if (!h || h.reset < now) {
      hits.set(key, { count: 1, reset: now + windowMs });
      return true;
    }
    return ++h.count <= limit;
  };
}
