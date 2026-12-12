import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { HealthService } from './health.service';

const isHealth = (req: { url: string }) => req.url.endsWith('/api/health');

describe('HealthService', () => {
  let service: HealthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(HealthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('returns the parsed payload for a healthy response', async () => {
    const result = firstValueFrom(service.check());
    http.expectOne(isHealth).flush({ status: 'ok', version: '1.2.3', db: 'ok' });
    await expect(result).resolves.toEqual({ status: 'ok', version: '1.2.3', db: 'ok' });
  });

  it('returns the body of a 503 response when the database is unavailable', async () => {
    const result = firstValueFrom(service.check());
    http
      .expectOne(isHealth)
      .flush(
        { status: 'degraded', version: '1.2.3', db: 'unavailable' },
        { status: 503, statusText: 'Service Unavailable' },
      );
    await expect(result).resolves.toEqual({
      status: 'degraded',
      version: '1.2.3',
      db: 'unavailable',
    });
  });

  it('errors on a 503 response whose body does not match the schema', async () => {
    const result = firstValueFrom(service.check());
    http.expectOne(isHealth).flush('upstream down', { status: 503, statusText: 'Unavailable' });
    await expect(result).rejects.toThrow();
  });

  it('errors on other HTTP failures', async () => {
    const result = firstValueFrom(service.check());
    http.expectOne(isHealth).flush('boom', { status: 500, statusText: 'Server Error' });
    await expect(result).rejects.toBeDefined();
  });

  it('errors when the response does not match the shared schema', async () => {
    const result = firstValueFrom(service.check());
    http.expectOne(isHealth).flush({ status: 'broken' });
    await expect(result).rejects.toThrow();
  });
});
