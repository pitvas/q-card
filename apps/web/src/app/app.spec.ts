import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { App } from './app';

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

  it('shows the API status after a successful health check', async () => {
    const fixture = TestBed.createComponent(App);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/health').flush({ status: 'ok', version: '1.2.3', db: 'ok' });
    await fixture.whenStable();
    expect(statusText(fixture.nativeElement)).toBe('API: ok (1.2.3)');
  });

  it('shows "unavailable" when the API request fails', async () => {
    const fixture = TestBed.createComponent(App);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/health').flush('boom', { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(statusText(fixture.nativeElement)).toBe('API: unavailable');
  });
});
