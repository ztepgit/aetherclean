import 'server-only';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
    throw new Error('Missing DATABASE_URL environment variable');
}

const globalForDb = globalThis as unknown as {
    pgClient: ReturnType<typeof postgres> | undefined;
};

// prepare: false จำเป็นสำหรับ Supabase Transaction Pooler (port 6543)
const client =
    globalForDb.pgClient ??
    postgres(connectionString, { prepare: false, max: 10 });

if (process.env.NODE_ENV !== 'production') {
    globalForDb.pgClient = client;
}

export const db = drizzle(client, { schema });
