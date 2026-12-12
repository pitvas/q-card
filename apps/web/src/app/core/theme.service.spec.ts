import { TestBed } from '@angular/core/testing';
import { THEME_KEY } from './preferences';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  const root = document.documentElement;

  afterEach(() => {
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
});
