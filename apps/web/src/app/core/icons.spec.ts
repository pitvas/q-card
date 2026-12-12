import { provideHttpClient } from '@angular/common/http';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { ICONS, provideIcons } from './icons';

// Иконки вставляются в обход санитизации Angular (icons.ts), поэтому допустимы только <svg> и <path>:
// обновление пакета с обработчиками, <style>, <foreignObject> или ссылками уронит этот тест.
const SAFE_SVG =
  /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="\d+" height="\d+" viewBox="[-\d. ]+">(<path d="[^"<>]*"\/>)+<\/svg>\s*$/;

describe('icons', () => {
  it('bundles every icon the shell uses as inline SVG', () => {
    expect(Object.keys(ICONS).sort()).toEqual([
      'brightness_auto',
      'dark_mode',
      'light_mode',
      'settings',
    ]);
    for (const svg of Object.values(ICONS)) expect(svg).toMatch(SAFE_SVG);
  });

  it('registers every icon by name', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideIcons()] });
    await TestBed.inject(ApplicationInitStatus).donePromise;
    const registry = TestBed.inject(MatIconRegistry);
    for (const name of Object.keys(ICONS)) {
      const svg = await firstValueFrom(registry.getNamedSvgIcon(name));
      expect(svg.tagName.toLowerCase()).toBe('svg');
    }
  });
});
