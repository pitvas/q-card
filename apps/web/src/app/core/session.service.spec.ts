import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LOCAL_DB, openLocalDb, type LocalDb } from './local-db';
import { SessionService } from './session.service';

const TOKEN = 'a'.repeat(43);
const OTHER = 'b'.repeat(43);

describe('SessionService', () => {
  let db: LocalDb;
  let http: HttpTestingController;
  let session: SessionService;

  beforeEach(() => {
    db = openLocalDb(`test-${crypto.randomUUID()}`);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LOCAL_DB, useValue: db },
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
    await vi.waitFor(
      () => http.expectOne({ method: 'POST', url: '/api/workspaces' }).flush({ token }),
      {
        timeout: 1000,
      },
    );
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
});
