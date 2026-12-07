import { mkdir, readdir, readFile } from 'node:fs/promises';

/** The only database surface the app uses: parameterized queries ($1, $2…) and raw scripts for migrations. */
export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
  exec(script: string): Promise<void>;
  close(): Promise<void>;
}

/**
 * `postgres://…` (Supabase, Neon, Docker…) uses the `postgres` driver.
 * Anything else is a folder for embedded PGlite, or `memory://` for tests.
 */
export async function openDb(url: string): Promise<Db> {
  if (/^postgres(ql)?:\/\//.test(url)) {
    const { default: postgres } = await import('postgres');
    // prepare: false keeps it compatible with Supabase's transaction pooler (port 6543).
    const sql = postgres(url, { prepare: false, onnotice: () => {} });
    return {
      query: (text, params = []) => sql.unsafe(text, params as never[]) as never,
      exec: async (script) => void (await sql.unsafe(script)),
      close: () => sql.end(),
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  if (!url.includes('://')) await mkdir(url, { recursive: true }); // first run: create ./data/pglite
  const pg = await PGlite.create(url);
  return {
    query: async (text, params = []) => (await pg.query(text, params)).rows as never,
    exec: async (script) => void (await pg.exec(script)),
    close: () => pg.close(),
  };
}

const MIGRATIONS_DIR = new URL('../migrations/', import.meta.url);

/** Applies every migrations/NNNN_name.sql not yet recorded, each in its own transaction. */
export async function migrate(db: Db): Promise<string[]> {
  await db.exec(
    'create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())',
  );
  const done = new Set((await db.query<{ name: string }>('select name from schema_migrations')).map((r) => r.name));
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
  const applied: string[] = [];
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(new URL(file, MIGRATIONS_DIR), 'utf8');
    // file names are checked by the regex above, so inlining them is safe
    try {
      await db.exec(`begin;\n${sql}\ninsert into schema_migrations (name) values ('${file}');\ncommit;`);
    } catch (err) {
      await db.exec('rollback').catch(() => {});
      throw new Error(`Migration ${file} failed`, { cause: err });
    }
    applied.push(file);
  }
  return applied;
}
