import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Pool } from 'pg';

/** Creates the challenge_020 schema (if needed) and loads the deterministic seed. */
export async function setupDatabase(pool: Pool): Promise<void> {
  const schema = await readFile(resolve(__dirname, 'schema.sql'), 'utf8');
  const seed = await readFile(resolve(__dirname, 'seed.sql'), 'utf8');
  await pool.query(schema);
  await pool.query(seed);
}
