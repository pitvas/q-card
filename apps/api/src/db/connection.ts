import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { Logger } from '@nestjs/common';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import type { PgAsyncDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { Pool } from 'pg';
import type { Env } from '../config/env.js';

/** Общий тип базы для node-postgres (прод) и PGlite (локально, тесты). */
export type Database = PgAsyncDatabase<PgQueryResultHKT>;

export interface DatabaseConnection {
  db: Database;
  close(): Promise<void>;
}

const logger = new Logger('Database');

/** apps/api/drizzle — одинаково из src/db (тесты) и dist/db (сборка). */
const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle', import.meta.url));

/**
 * Прод (задан DATABASE_URL): пул `pg` к pooled-строке Neon; миграции применяет CI.
 * Иначе PGlite: миграции применяются сразу, чтобы локальная база не требовала шагов.
 */
export async function openDatabase(
  env: Pick<Env, 'PGLITE_DATA_DIR'> & Partial<Pick<Env, 'DATABASE_URL'>>,
): Promise<DatabaseConnection> {
  if (env.DATABASE_URL) {
    // Neon сам пулит соединения (PgBouncer), поэтому свой пул маленький.
    const pool = new Pool({
      connectionString: env.DATABASE_URL,
      max: 5,
      connectionTimeoutMillis: 5_000,
      // Зависший запрос не держит слот пула и /api/health бесконечно.
      statement_timeout: 5_000,
      query_timeout: 10_000,
    });
    // Без слушателя обрыв простаивающего соединения (рестарт compute Neon) роняет процесс.
    pool.on('error', (error) => logger.error(`Idle Postgres connection failed: ${error.message}`));
    return { db: drizzlePg({ client: pool }), close: () => pool.end() };
  }

  if (!env.PGLITE_DATA_DIR.startsWith('memory://')) {
    mkdirSync(env.PGLITE_DATA_DIR, { recursive: true });
  }
  const client = new PGlite(env.PGLITE_DATA_DIR);
  const db = drizzlePglite({ client });
  await migratePglite(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return { db, close: () => client.close() };
}
