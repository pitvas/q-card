import { Inject, Injectable } from '@nestjs/common';
import type { HealthResponse } from '@q-card/shared';
import { sql } from 'drizzle-orm';
import { ENV, type Env } from '../config/env.js';
import type { Database } from '../db/connection.js';
import { DATABASE } from '../db/database.module.js';

@Injectable()
export class HealthService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(ENV) private readonly env: Pick<Env, 'APP_VERSION'>,
  ) {}

  /** Проверяет базу запросом `select 1`; любая ошибка — база недоступна. */
  async check(): Promise<HealthResponse> {
    const dbOk = await this.db.execute(sql`select 1`).then(
      () => true,
      () => false,
    );
    return dbOk
      ? { status: 'ok', version: this.env.APP_VERSION, db: 'ok' }
      : { status: 'degraded', version: this.env.APP_VERSION, db: 'unavailable' };
  }
}
