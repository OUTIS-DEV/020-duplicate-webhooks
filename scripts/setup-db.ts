import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { Pool } from 'pg';
import { loadConfig } from '../src/config';
import { setupDatabase } from '../src/database/setup';

dotenv.config({ path: resolve(__dirname, '../.env') });

async function main(): Promise<void> {
  const pool = new Pool({ connectionString: loadConfig().databaseUrl });
  try {
    await setupDatabase(pool);
    const orders = await pool.query<{ count: number }>('SELECT COUNT(*)::int AS count FROM challenge_020.orders');
    console.log(`Kettle & Crumb ready: 5 products, ${orders.rows[0].count} orders from yesterday in challenge_020.`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
