import { Inject, Injectable } from '@nestjs/common';
import type { HealthResponse } from '@q-card/shared';
import { sql } from 'drizzle-orm';
import { ENV, type Env } from '../config/env.js';
import type { Database } from '../db/connection.js';
import { DATABASE } from '../db/database.module.js';

/**
 * Успешная проверка базы кэшируется: публичный /api/health, который дёргает внешний пингер,
 * иначе не дал бы Neon Free уснуть (scale-to-zero через 5 мин, лимит 100 CU-часов, DECISIONS §8).
 * Неудача не кэшируется — восстановление базы видно сразу.
 */
const DB_CHECK_TTL_MS = 30 * 60_000;

@Injectable()
export class HealthService {
  private dbOkUntil = 0;

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(ENV) private readonly env: Pick<Env, 'APP_VERSION'>,
  ) {}

  /** Проверяет базу запросом `select 1` (не чаще раза в 30 мин при успехе); ошибка — база недоступна. */
  async check(): Promise<HealthResponse> {
    const dbOk = Date.now() < this.dbOkUntil || (await this.queryDatabase());
    return dbOk
      ? { status: 'ok', version: this.env.APP_VERSION, db: 'ok' }
      : { status: 'degraded', version: this.env.APP_VERSION, db: 'unavailable' };
  }

  private async queryDatabase(): Promise<boolean> {
    const ok = await this.db.execute(sql`select 1`).then(
      () => true,
      () => false,
    );
    if (ok) this.dbOkUntil = Date.now() + DB_CHECK_TTL_MS;
    return ok;
  }
}
