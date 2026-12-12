import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { LANG_KEY, readPreference, resolveLang, writePreference, type Lang } from './preferences';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly document = inject(DOCUMENT);
  private readonly transloco = inject(TranslocoService);
  private readonly current = signal<Lang>(
    resolveLang(readPreference(LANG_KEY), this.document.defaultView?.navigator.language),
  );
  /** Только для чтения: менять язык — через use(), чтобы выбор сохранился и применился. */
  readonly lang = this.current.asReadonly();

  /** Загружает переводы стартового языка до первой отрисовки (provideAppInitializer). Выбор не сохраняет. */
  init(): Promise<void> {
    return this.activate(this.lang());
  }

  /** Переключение пользователем: язык сохраняется на устройстве. */
  async use(lang: Lang): Promise<void> {
    await this.activate(lang);
    writePreference(LANG_KEY, lang);
  }

  private async activate(lang: Lang): Promise<void> {
    await firstValueFrom(this.transloco.load(lang));
    this.transloco.setActiveLang(lang);
    this.document.documentElement.lang = lang;
    this.current.set(lang);
  }
}
