import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { TitleStrategy, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoService } from '@jsverse/transloco';
import { translocoTesting } from '../../testing/transloco';
import { TranslatedTitleStrategy } from './translated-title-strategy';

@Component({ template: '' })
class Blank {}

describe('TranslatedTitleStrategy', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [translocoTesting()],
      providers: [
        provideRouter([
          { path: '', component: Blank },
          { path: 'settings', title: 'settings.title', component: Blank },
        ]),
        { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
      ],
    });
  });

  it('uses the app name alone for a route without a title', async () => {
    await RouterTestingHarness.create('/');
    expect(TestBed.inject(Title).getTitle()).toBe('q-card');
  });

  it('translates the route title and follows language changes', async () => {
    await RouterTestingHarness.create('/settings');
    expect(TestBed.inject(Title).getTitle()).toBe('Settings · q-card');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    expect(TestBed.inject(Title).getTitle()).toBe('Настройки · q-card');
  });
});
