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

  it('registers the icons by name', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideIcons()] });
    await TestBed.inject(ApplicationInitStatus).donePromise;
    const svg = await firstValueFrom(TestBed.inject(MatIconRegistry).getNamedSvgIcon('settings'));
    expect(svg.tagName.toLowerCase()).toBe('svg');
  });
});
