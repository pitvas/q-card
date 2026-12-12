import { pgTable, text } from 'drizzle-orm/pg-core';

/** Служебные значения сервера, например `last_cleanup_at` (DECISIONS §7). */
export const appMeta = pgTable('app_meta', {
  key: text().primaryKey(),
  value: text().notNull(),
});
