// `npm run db:migrate`: apply migrations to DATABASE_URL (e.g. Supabase) or the local embedded DB.
import { fileURLToPath } from 'node:url';
import { migrate, openDb } from './db.ts';

const db = await openDb(process.env.DATABASE_URL || fileURLToPath(new URL('../../data/pglite', import.meta.url)));
const applied = await migrate(db);
console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date.');
await db.close();
