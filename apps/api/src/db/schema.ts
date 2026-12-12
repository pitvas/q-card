import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/** Служебные значения сервера, например `last_cleanup_at` (DECISIONS §7). */
export const appMeta = pgTable('app_meta', {
  key: text().primaryKey(),
  value: text().notNull(),
});

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

/**
 * Пространство гостя или аккаунта (DECISIONS §7). `touched_at` — первое собственное действие
 * (выставляется с M5); `last_active_at` — для удаления гостей после 90 дней без активности.
 */
export const workspaces = pgTable('workspaces', {
  id: uuid().primaryKey().defaultRandom(),
  createdAt: timestamptz('created_at').notNull().defaultNow(),
  touchedAt: timestamptz('touched_at'),
  lastActiveAt: timestamptz('last_active_at').notNull().defaultNow(),
});

/** Устройство пространства: в базе только SHA-256 его токена (DECISIONS §4). */
export const devices = pgTable(
  'devices',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    lastSeenAt: timestamptz('last_seen_at').notNull().defaultNow(),
  },
  // Удаление пространства каскадом ищет его устройства — без индекса это полный проход таблицы.
  (table) => ({ workspaceIdx: index('devices_workspace_id_idx').on(table.workspaceId) }),
);
