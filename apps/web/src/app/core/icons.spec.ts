import { provideHttpClient } from '@angular/common/http';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatIconRegistry } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { ICONS, provideIcons } from './icons';

describe('icons', () => {
  it('bundles every icon the shell uses as inline SVG', () => {
    expect(Object.keys(ICONS).sort()).toEqual([
      'brightness_auto',
      'dark_mode',
      'light_mode',
      'settings',
    ]);
    for (const svg of Object.values(ICONS)) expect(svg.startsWith('<svg')).toBe(true);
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
