import { TestBed } from '@angular/core/testing';
import { translocoTesting } from '../../testing/transloco';
import { DecksPage } from './decks-page';

describe('DecksPage', () => {
  it('shows the empty state in Russian', async () => {
    TestBed.configureTestingModule({ imports: [DecksPage, translocoTesting('ru')] });
    const fixture = TestBed.createComponent(DecksPage);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Колоды');
    expect(element.querySelector('p')?.textContent).toContain('Колод пока нет');
  });
});
