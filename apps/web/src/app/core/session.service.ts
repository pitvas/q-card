import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { createWorkspaceResponseSchema } from '@q-card/shared';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { LOCAL_DB } from './local-db';

/**
 * Токен устройства: из IndexedDB или новое гостевое пространство при первом визите (DECISIONS §4).
 * Параллельные вызовы ждут один запрос.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly db = inject(LOCAL_DB);
  private readonly http = inject(HttpClient);
  private pending: Promise<string> | null = null;

  token(): Promise<string> {
    this.pending ??= this.loadOrCreate().catch((error: unknown) => {
      // Неудача не запоминается: следующий запрос попробует снова (Render мог спать).
      this.pending = null;
      throw error;
    });
    return this.pending;
  }

  /**
   * Сервер не узнал токен (401): забыть его, следующий `token()` создаст новое пространство.
   * Сбрасывается только тот токен, который отвергли, — параллельные 401 не создают лишних пространств.
   */
  async reset(rejected: string): Promise<void> {
    const saved = await this.db.session.get('current');
    if (saved && saved.token !== rejected) return;
    await this.db.session.delete('current');
    this.pending = null;
  }

  private async loadOrCreate(): Promise<string> {
    const saved = await this.db.session.get('current');
    if (saved) return saved.token;
    const body = await firstValueFrom(
      this.http.post<unknown>(`${environment.apiBaseUrl}/api/workspaces`, null),
    );
    const { token } = createWorkspaceResponseSchema.parse(body);
    await this.db.session.put({ id: 'current', token });
    return token;
  }
}
