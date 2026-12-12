import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { TitleStrategy, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { provideIcons } from '../core/icons';
import { TranslatedTitleStrategy } from '../core/translated-title-strategy';
import { translocoTesting } from '../../testing/transloco';

describe('Shell', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [translocoTesting()],
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideIcons(),
        { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
      ],
    });
  });

  it('shows the toolbar and the decks screen at /', async () => {
    const harness = await RouterTestingHarness.create('/');
    const root: HTMLElement = harness.routeNativeElement!.ownerDocument.body;
    expect(root.querySelector('header mat-toolbar')).not.toBeNull();
    expect(root.querySelector('mat-toolbar a[href="/"]')?.textContent?.trim()).toBe('q-card');
    expect(root.querySelector('a[href="/settings"]')?.getAttribute('aria-label')).toBe('Settings');
    expect(root.querySelector('main h1')?.textContent?.trim()).toBe('Decks');
    expect(TestBed.inject(Title).getTitle()).toBe('Decks · q-card');
  });

  it('opens settings and marks the link as the current page', async () => {
    const harness = await RouterTestingHarness.create('/settings');
    const root: HTMLElement = harness.routeNativeElement!.ownerDocument.body;
    expect(root.querySelector('a[href="/settings"]')?.getAttribute('aria-current')).toBe('page');
    expect(TestBed.inject(Title).getTitle()).toBe('Settings · q-card');
  });

  it('sends unknown addresses to the decks screen', async () => {
    const harness = await RouterTestingHarness.create('/nope');
    expect(
      harness.routeNativeElement!.ownerDocument.querySelector('main h1')?.textContent?.trim(),
    ).toBe('Decks');
  });
});
