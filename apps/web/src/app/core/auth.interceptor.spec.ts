import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { SessionService } from './session.service';

const TOKEN = 'a'.repeat(43);
const FRESH = 'b'.repeat(43);

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let session: { token: ReturnType<typeof vi.fn>; reset: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    session = {
      token: vi.fn().mockResolvedValue(TOKEN),
      reset: vi.fn().mockResolvedValue(undefined),
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: session },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  const nextRequest = (url: string) => vi.waitFor(() => backend.expectOne(url), { timeout: 1000 });

  it('adds the device token to API requests', async () => {
    const result = firstValueFrom(http.get('/api/workspaces/current'));
    const req = await nextRequest('/api/workspaces/current');
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`);
    req.flush({ ok: true });
    await expect(result).resolves.toEqual({ ok: true });
  });

  it.each([
    ['GET', '/api/health'],
    ['POST', '/api/workspaces'],
  ])('leaves the public route %s %s alone', async (method, url) => {
    const result = firstValueFrom(http.request(method, url));
    const req = backend.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
    await result;
    expect(session.token).not.toHaveBeenCalled();
  });

  it('leaves requests to other hosts alone', async () => {
    const result = firstValueFrom(http.get('https://example.com/api/workspaces/current'));
    const req = backend.expectOne('https://example.com/api/workspaces/current');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
    await result;
  });

  it('replaces a rejected token once and retries', async () => {
    session.token.mockResolvedValueOnce(TOKEN).mockResolvedValueOnce(FRESH);
    const result = firstValueFrom(http.get('/api/workspaces/current'));
    (await nextRequest('/api/workspaces/current')).flush(
      { code: 'workspace_not_found', message: 'x' },
      { status: 401, statusText: 'Unauthorized' },
    );
    const retry = await nextRequest('/api/workspaces/current');
    expect(retry.request.headers.get('Authorization')).toBe(`Bearer ${FRESH}`);
    retry.flush({ ok: true });
    await expect(result).resolves.toEqual({ ok: true });
    expect(session.reset).toHaveBeenCalledWith(TOKEN);
  });

  it('gives up after the second 401', async () => {
    session.token.mockResolvedValueOnce(TOKEN).mockResolvedValueOnce(FRESH);
    const result = firstValueFrom(http.get('/api/workspaces/current'));
    const notFound = { code: 'workspace_not_found', message: 'x' };
    const unauthorized = { status: 401, statusText: 'Unauthorized' };
    (await nextRequest('/api/workspaces/current')).flush(notFound, unauthorized);
    (await nextRequest('/api/workspaces/current')).flush(notFound, unauthorized);
    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(session.reset).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['missing_token', { code: 'missing_token', message: 'x' }],
    ['an unknown body', {}],
  ])('keeps the token on a 401 with %s', async (_case, body) => {
    const result = firstValueFrom(http.get('/api/workspaces/current'));
    (await nextRequest('/api/workspaces/current')).flush(body, {
      status: 401,
      statusText: 'Unauthorized',
    });
    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(session.reset).not.toHaveBeenCalled();
  });

  it('does not touch the token on other errors', async () => {
    const result = firstValueFrom(http.get('/api/workspaces/current'));
    (await nextRequest('/api/workspaces/current')).flush({}, { status: 500, statusText: 'Error' });
    await expect(result).rejects.toMatchObject({ status: 500 });
    expect(session.reset).not.toHaveBeenCalled();
  });
});
