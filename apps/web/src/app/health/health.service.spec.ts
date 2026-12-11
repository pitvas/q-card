import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { HealthService } from './health.service';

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

  it('returns the parsed payload for a valid response', async () => {
    const result = firstValueFrom(service.check());
    http.expectOne('/api/health').flush({ status: 'ok', version: '1.2.3', db: 'ok' });
    await expect(result).resolves.toEqual({ status: 'ok', version: '1.2.3', db: 'ok' });
  });

  it('errors when the response does not match the shared schema', async () => {
    const result = firstValueFrom(service.check());
    http.expectOne('/api/health').flush({ status: 'broken' });
    await expect(result).rejects.toThrow();
  });
});
