import { TestBed } from '@angular/core/testing';
import { THEME_KEY } from './preferences';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  const root = document.documentElement;

  beforeEach(() => {
    for (const [content, media] of [
      ['#fbf8ff', '(prefers-color-scheme: light)'],
      ['#121319', '(prefers-color-scheme: dark)'],
    ]) {
      const meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.content = content;
      meta.media = media;
      document.head.appendChild(meta);
    }
  });

  afterEach(() => {
    document.head.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.remove());
    localStorage.clear();
    root.classList.remove('theme-light', 'theme-dark');
  });

  it('follows the system by default and sets no class', () => {
    const service = TestBed.inject(ThemeService);
    expect(service.preference()).toBe('system');
    expect(root.classList.contains('theme-light')).toBe(false);
    expect(root.classList.contains('theme-dark')).toBe(false);
  });

  it('restores a saved choice', () => {
    localStorage.setItem(THEME_KEY, 'dark');
    const service = TestBed.inject(ThemeService);
    expect(service.preference()).toBe('dark');
    expect(root.classList.contains('theme-dark')).toBe(true);
  });

  it('switches the class on <html> and saves the choice', () => {
    const service = TestBed.inject(ThemeService);
    service.set('dark');
    expect(root.classList.contains('theme-dark')).toBe(true);
    service.set('light');
    expect(root.classList.contains('theme-dark')).toBe(false);
    expect(root.classList.contains('theme-light')).toBe(true);
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    service.set('system');
    expect(root.classList.contains('theme-light')).toBe(false);
    expect(localStorage.getItem(THEME_KEY)).toBe('system');
  });

  it('paints the browser bar in the forced theme colour and restores it for the system theme', () => {
    const service = TestBed.inject(ThemeService);
    const colours = () =>
      Array.from(document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')).map(
        (meta) => meta.content,
      );
    expect(colours()).toEqual(['#fbf8ff', '#121319']);
    service.set('dark');
    expect(colours()).toEqual(['#121319', '#121319']);
    service.set('light');
    expect(colours()).toEqual(['#fbf8ff', '#fbf8ff']);
    service.set('system');
    expect(colours()).toEqual(['#fbf8ff', '#121319']);
  });
});
