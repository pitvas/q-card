import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LOCAL_DB, openLocalDb, type LocalDb } from './local-db';
import {
  SESSION_LOCK,
  SessionService,
  WORKSPACE_CREATE_TIMEOUT,
  type SessionLock,
} from './session.service';

const TOKEN = 'a'.repeat(43);
const OTHER = 'b'.repeat(43);
const CREATE = { method: 'POST', url: '/api/workspaces' };

/** Общий для «вкладок» мьютекс: заменяет `navigator.locks`, которого нет в jsdom. */
function createMutex(): SessionLock {
  let tail: Promise<unknown> = Promise.resolve();
  return (fn) => {
    const run = tail.then(fn);
    tail = run.catch(() => undefined);
    return run;
  };
}

/**
 * Отвечает на все запросы создания пространства (каждый — новым токеном), пока `until` не
 * завершится. Возвращает число запросов: лишний POST виден как счётчик, а не как зависший тест.
 */
async function serveCreates(
  controllers: HttpTestingController[],
  until: Promise<unknown>,
): Promise<number> {
  let settled = false;
  void until.then(
    () => (settled = true),
    () => (settled = true),
  );
  let count = 0;
  const deadline = Date.now() + 1000;
  while (!settled && Date.now() < deadline) {
    for (const controller of controllers) {
      for (const request of controller.match(CREATE)) {
        count += 1;
        request.flush({ token: String(count).repeat(43) });
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  return count;
}

describe('SessionService', () => {
  let db: LocalDb;
  let http: HttpTestingController;
  let session: SessionService;
  let dbName: string;
  let lock: SessionLock;

  beforeEach(() => {
    dbName = `test-${crypto.randomUUID()}`;
    db = openLocalDb(dbName);
    lock = createMutex();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LOCAL_DB, useValue: db },
        { provide: SESSION_LOCK, useValue: lock },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionService);
  });

  afterEach(async () => {
    http.verify();
    await db.delete();
  });

  /** Ждёт запрос создания пространства (Dexie асинхронный) и отвечает на него. */
  async function answerCreate(token: string): Promise<void> {
    await vi.waitFor(() => http.expectOne(CREATE).flush({ token }), {
      timeout: 1000,
    });
  }

  it('creates a workspace on the first visit and stores the token', async () => {
    const token = session.token();
    await answerCreate(TOKEN);
    await expect(token).resolves.toBe(TOKEN);
    expect(await db.session.get('current')).toEqual({ id: 'current', token: TOKEN });
  });

  it('reuses the stored token without a request', async () => {
    await db.session.put({ id: 'current', token: TOKEN });
    await expect(session.token()).resolves.toBe(TOKEN);
  });

  it('sends one request for parallel callers', async () => {
    const both = Promise.all([session.token(), session.token()]);
    await answerCreate(TOKEN);
    await expect(both).resolves.toEqual([TOKEN, TOKEN]);
  });

  it('rejects a malformed server answer and retries on the next call', async () => {
    const broken = session.token();
    await answerCreate('short');
    await expect(broken).rejects.toThrow();
    expect(await db.session.get('current')).toBeUndefined();

    const retry = session.token();
    await answerCreate(TOKEN);
    await expect(retry).resolves.toBe(TOKEN);
  });

  it('replaces a rejected token with a new workspace', async () => {
    await db.session.put({ id: 'current', token: TOKEN });
    await session.token();
    await session.reset(TOKEN);
    const fresh = session.token();
    await answerCreate(OTHER);
    await expect(fresh).resolves.toBe(OTHER);
  });

  it('ignores a reset for a token that was already replaced', async () => {
    await db.session.put({ id: 'current', token: OTHER });
    await session.reset(TOKEN);
    await expect(session.token()).resolves.toBe(OTHER);
  });

  it('keeps one creation when a parallel 401 resets a missing token mid-flight', async () => {
    const first = session.token();
    const inFlight = await vi.waitFor(() => http.expectOne(CREATE), { timeout: 1000 });
    // Вторая повторная попытка интерсептора: reset отвергнутого токена, которого уже нет в базе.
    await session.reset(OTHER);
    const both = Promise.all([first, session.token()]);
    inFlight.flush({ token: TOKEN });
    expect(await serveCreates([http], both)).toBe(0);
    await expect(both).resolves.toEqual([TOKEN, TOKEN]);
  });

  it('creates one workspace for two tabs on the first visit', async () => {
    // Вторая вкладка: свой HttpClient, своё соединение Dexie с той же базой, общий мьютекс.
    const tabB = createEnvironmentInjector(
      [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LOCAL_DB, useValue: openLocalDb(dbName) },
        { provide: SESSION_LOCK, useValue: lock },
        SessionService,
      ],
      TestBed.inject(EnvironmentInjector),
    );
    const httpB = tabB.get(HttpTestingController);
    const sessionB = tabB.get(SessionService);

    const both = Promise.all([session.token(), sessionB.token()]);
    const posts = await serveCreates([http, httpB], both);
    expect(posts).toBe(1);
    const [a, b] = await both;
    expect(a).toBe(b);
    expect(await db.session.get('current')).toEqual({ id: 'current', token: a });

    httpB.verify();
    tabB.get(LOCAL_DB).close();
    tabB.destroy();
  });

  it('picks up a token another tab stored after a reset of the old one', async () => {
    await db.session.put({ id: 'current', token: TOKEN });
    await expect(session.token()).resolves.toBe(TOKEN);
    // Другая вкладка уже заменила отвергнутый токен.
    await db.session.put({ id: 'current', token: OTHER });
    await session.reset(TOKEN);
    await expect(session.token()).resolves.toBe(OTHER);
  });

  it('creates the workspace once when the token cannot be stored', async () => {
    const failure = () => Promise.reject(new Error('QuotaExceededError'));
    vi.spyOn(db.session, 'add').mockImplementation(failure as never);
    vi.spyOn(db.session, 'put').mockImplementation(failure as never);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const tokens: string[] = [];
    let posts = 0;
    for (let i = 0; i < 3; i += 1) {
      const next = session.token();
      posts += await serveCreates([http], next);
      tokens.push(await next);
    }
    expect(posts).toBe(1);
    expect(new Set(tokens).size).toBe(1);
    expect(warn).toHaveBeenCalled();
    expect(JSON.stringify(warn.mock.calls)).not.toContain(tokens[0]);
  });

  it('gives up on a hung creation and retries on the next call', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LOCAL_DB, useValue: db },
        { provide: WORKSPACE_CREATE_TIMEOUT, useValue: 50 },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionService);

    const hung = session.token();
    const request = await vi.waitFor(() => http.expectOne(CREATE), { timeout: 1000, interval: 1 });
    const outcome = await Promise.race([
      hung.then(
        () => 'resolved',
        (error: unknown) => (error instanceof Error ? error.name : 'rejected'),
      ),
      new Promise((resolve) => setTimeout(() => resolve('still pending'), 1000)),
    ]);
    expect(outcome).toBe('TimeoutError');
    expect(request.cancelled).toBe(true);

    const retry = session.token();
    await answerCreate(TOKEN);
    await expect(retry).resolves.toBe(TOKEN);
  });

  it('converges on the first stored token when two tabs create without a lock', async () => {
    const passthrough: SessionLock = (fn) => fn();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LOCAL_DB, useValue: db },
        { provide: SESSION_LOCK, useValue: passthrough },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionService);
    const tabB = createEnvironmentInjector(
      [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LOCAL_DB, useValue: openLocalDb(dbName) },
        { provide: SESSION_LOCK, useValue: passthrough },
        SessionService,
      ],
      TestBed.inject(EnvironmentInjector),
    );
    const httpB = tabB.get(HttpTestingController);
    const sessionB = tabB.get(SessionService);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const a = session.token();
    const b = sessionB.token();
    // Без замка обе вкладки успевают отправить POST.
    const [requestA, requestB] = await vi.waitFor(
      () => [http.expectOne(CREATE), httpB.expectOne(CREATE)] as const,
      { timeout: 1000 },
    );
    requestA.flush({ token: TOKEN });
    await expect(a).resolves.toBe(TOKEN);
    // Вторая вкладка: `add` падает с ConstraintError, берётся токен победителя.
    requestB.flush({ token: OTHER });
    await expect(b).resolves.toBe(TOKEN);
    expect(warn).not.toHaveBeenCalled();
    await expect(sessionB.token()).resolves.toBe(TOKEN);
    expect(await db.session.get('current')).toEqual({ id: 'current', token: TOKEN });

    httpB.verify();
    tabB.get(LOCAL_DB).close();
    tabB.destroy();
  });
});
