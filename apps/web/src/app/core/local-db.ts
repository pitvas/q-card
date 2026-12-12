import { InjectionToken } from '@angular/core';
import Dexie, { type EntityTable } from 'dexie';

/** Токен устройства — одна запись с ключом `current` (DECISIONS §4, §5). */
export interface SessionRecord {
  id: 'current';
  token: string;
}

export type LocalDb = Dexie & { session: EntityTable<SessionRecord, 'id'> };

/**
 * Локальная база клиента. Новые таблицы (колоды, карточки, outbox — M6) добавляются
 * новой версией схемы: `db.version(2).stores({...})`, прежние версии не меняются.
 */
export function openLocalDb(name = 'q-card'): LocalDb {
  const db = new Dexie(name) as LocalDb;
  db.version(1).stores({ session: 'id' });
  return db;
}

export const LOCAL_DB = new InjectionToken<LocalDb>('LOCAL_DB', {
  providedIn: 'root',
  factory: () => openLocalDb(),
});
