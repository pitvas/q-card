import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { createWorkspaceResponseSchema } from '@q-card/shared';
import { firstValueFrom, timeout } from 'rxjs';
import { environment } from '../../environments/environment';
import { LOCAL_DB } from './local-db';

/** Выполняет `fn` под замком, общим для всех вкладок приложения. */
export type SessionLock = <T>(fn: () => Promise<T>) => Promise<T>;

/**
 * Замок на создание пространства: Web Locks API, где он есть, иначе без замка
 * (старые браузеры и jsdom; тесты подставляют свой мьютекс).
 */
export const SESSION_LOCK = new InjectionToken<SessionLock>('SESSION_LOCK', {
  providedIn: 'root',
  factory: () => (fn) =>
    typeof navigator !== 'undefined' && 'locks' in navigator
      ? navigator.locks.request('q-card-session', fn)
      : fn(),
});

/**
 * Сколько ждать ответа на создание пространства. Запрос идёт под замком между вкладками:
 * зависший POST без таймаута навсегда заблокировал бы `token()` во всех вкладках.
 * Холодный старт Render Free — до минуты, поэтому с запасом.
 */
export const WORKSPACE_CREATE_TIMEOUT_MS = 90_000;

/** Таймаут создания пространства; токен нужен, чтобы тесты не ждали 90 с. */
export const WORKSPACE_CREATE_TIMEOUT = new InjectionToken<number>('WORKSPACE_CREATE_TIMEOUT', {
  providedIn: 'root',
  factory: () => WORKSPACE_CREATE_TIMEOUT_MS,
});

/**
 * Токен устройства: из IndexedDB или новое гостевое пространство при первом визите (DECISIONS §4).
 *
 * - Токен читается из Dexie при каждом вызове, без кэша в памяти: вкладки видят изменения
 *   друг друга, и вкладка с отвергнутым токеном подхватывает новый.
 * - Создание идёт одно на вкладку (параллельные вызовы ждут один запрос) и под замком между
 *   вкладками; внутри замка база перечитывается, запись — `add`, чужой токен не перезаписывается.
 * - `reset` не трогает идущее создание: параллельные 401 не создают второе пространство.
 * - Если токен не удалось записать, он живёт в памяти вкладки: новое пространство не создаётся.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly db = inject(LOCAL_DB);
  private readonly http = inject(HttpClient);
  private readonly lock = inject(SESSION_LOCK);
  private readonly createTimeout = inject(WORKSPACE_CREATE_TIMEOUT);
  private creating: Promise<string> | null = null;
  /** Токен созданного пространства, который не удалось записать в IndexedDB. */
  private unsaved: string | null = null;

  async token(): Promise<string> {
    const saved = await this.db.session.get('current');
    if (saved) return saved.token;
    if (this.unsaved) return this.unsaved;
    // Неудача не запоминается: следующий вызов попробует снова (Render мог спать).
    this.creating ??= this.lock(() => this.create()).finally(() => (this.creating = null));
    return this.creating;
  }

  /**
   * Сервер не узнал токен (401): забыть его, следующий `token()` создаст новое пространство.
   * Сбрасывается только тот токен, который отвергли: запись, которую уже заменила другая
   * вкладка или параллельный запрос, остаётся.
   */
  async reset(rejected: string): Promise<void> {
    if (this.unsaved === rejected) this.unsaved = null;
    await this.db.transaction('rw', this.db.session, async () => {
      const saved = await this.db.session.get('current');
      if (saved?.token === rejected) await this.db.session.delete('current');
    });
  }

  private async create(): Promise<string> {
    // Пока ждали замок, другая вкладка могла создать пространство.
    const saved = await this.db.session.get('current');
    if (saved) return saved.token;
    const body = await firstValueFrom(
      this.http
        .post<unknown>(`${environment.apiBaseUrl}/api/workspaces`, null)
        .pipe(timeout(this.createTimeout)),
    );
    const { token } = createWorkspaceResponseSchema.parse(body);
    try {
      await this.db.session.add({ id: 'current', token });
    } catch (error: unknown) {
      // Без замка (нет Web Locks) другая вкладка могла успеть первой: берём её токен.
      const winner = await this.db.session.get('current').catch(() => undefined);
      if (winner) return winner.token;
      // Пространство уже создано: повторный POST упрётся в лимит гостей на IP (DECISIONS §8).
      // В лог — только имя ошибки: сообщение Dexie может содержать записываемое значение.
      const reason = error instanceof Error ? error.name : 'unknown';
      console.warn(`Device token could not be stored (${reason}); keeping it in memory`);
      this.unsaved = token;
    }
    return token;
  }
}
