import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, map, of } from 'rxjs';
import { LanguageService } from '../core/language.service';
import { LANGS, type Lang, type ThemePreference } from '../core/preferences';
import { ThemeService } from '../core/theme.service';
import { HealthService } from '../health/health.service';

interface StatusMessage {
  key: string;
  params?: Record<string, string>;
}

/** SHA коммита сокращается до 7 символов, как в GitHub; `dev` остаётся как есть. */
function shortVersion(version: string): string {
  return /^[0-9a-f]{40}$/.test(version) ? version.slice(0, 7) : version;
}

@Component({
  selector: 'app-settings-page',
  imports: [MatButtonToggleGroup, MatButtonToggle, MatIcon, TranslocoPipe],
  templateUrl: './settings-page.html',
  styleUrl: './settings-page.scss',
})
export class SettingsPage {
  protected readonly theme = inject(ThemeService);
  protected readonly language = inject(LanguageService);
  private readonly health = inject(HealthService);

  protected readonly themes: readonly { value: ThemePreference; icon: string }[] = [
    { value: 'system', icon: 'brightness_auto' },
    { value: 'light', icon: 'light_mode' },
    { value: 'dark', icon: 'dark_mode' },
  ];
  protected readonly langs = LANGS;

  protected readonly apiStatus = toSignal(
    this.health.check().pipe(
      map(({ db, version }): StatusMessage => ({
        key: db === 'ok' ? 'status.ok' : 'status.dbUnavailable',
        params: { version: shortVersion(version) },
      })),
      catchError(() => of<StatusMessage>({ key: 'status.unavailable' })),
    ),
    { initialValue: { key: 'status.checking' } as StatusMessage },
  );

  protected setTheme(value: ThemePreference): void {
    this.theme.set(value);
  }

  protected setLang(value: Lang): void {
    void this.language.use(value);
  }
}
