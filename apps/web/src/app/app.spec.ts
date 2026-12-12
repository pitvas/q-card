import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { App } from './app';

const isHealth = (req: { url: string }) => req.url.endsWith('/api/health');

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  function statusText(element: HTMLElement): string | undefined {
    return element.querySelector('[data-testid="api-status"]')?.textContent?.trim();
  }

  async function render(flush: (http: HttpTestingController) => void): Promise<string | undefined> {
    const fixture = TestBed.createComponent(App);
    flush(TestBed.inject(HttpTestingController));
    await fixture.whenStable();
    return statusText(fixture.nativeElement);
  }

  it('shows API and DB status with the version', async () => {
    const text = await render((http) =>
      http.expectOne(isHealth).flush({ status: 'ok', version: 'dev', db: 'ok' }),
    );
    expect(text).toBe('API: ok, DB: ok (dev)');
  });

  it('shortens a commit SHA to 7 characters', async () => {
    const sha = '0123456789abcdef0123456789abcdef01234567';
    const text = await render((http) =>
      http.expectOne(isHealth).flush({ status: 'ok', version: sha, db: 'ok' }),
    );
    expect(text).toBe('API: ok, DB: ok (0123456)');
  });

  it('shows the database as unavailable on a 503', async () => {
    const text = await render((http) =>
      http
        .expectOne(isHealth)
        .flush(
          { status: 'degraded', version: 'dev', db: 'unavailable' },
          { status: 503, statusText: 'Service Unavailable' },
        ),
    );
    expect(text).toBe('API: ok, DB: unavailable (dev)');
  });

  it('shows "unavailable" when the API request fails', async () => {
    const text = await render((http) =>
      http.expectOne(isHealth).flush('boom', { status: 500, statusText: 'Server Error' }),
    );
    expect(text).toBe('API: unavailable');
  });
});
