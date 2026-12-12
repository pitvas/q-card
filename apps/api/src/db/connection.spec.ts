import { sql } from 'drizzle-orm';
import { openDatabase, type DatabaseConnection } from './connection.js';
import { appMeta } from './schema.js';

describe('openDatabase (PGlite)', () => {
  let connection: DatabaseConnection;

  beforeEach(async () => {
    connection = await openDatabase({ PGLITE_DATA_DIR: 'memory://' });
  });

  afterEach(async () => {
    await connection.close();
  });

  it('applies migrations, so app_meta exists and is empty', async () => {
    await expect(connection.db.select().from(appMeta)).resolves.toEqual([]);
  });

  it('round-trips a row through app_meta', async () => {
    await connection.db.insert(appMeta).values({ key: 'last_cleanup_at', value: '2026-12-11' });
    await expect(connection.db.select().from(appMeta)).resolves.toEqual([
      { key: 'last_cleanup_at', value: '2026-12-11' },
    ]);
  });

  it('answers a raw query', async () => {
    await expect(connection.db.execute(sql`select 1`)).resolves.toBeDefined();
  });
});
