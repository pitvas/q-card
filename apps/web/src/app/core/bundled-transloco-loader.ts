import { Injectable } from '@angular/core';
import type { Translation, TranslocoLoader } from '@jsverse/transloco';
import { of, type Observable } from 'rxjs';
import en from '../../i18n/en.json';
import ru from '../../i18n/ru.json';
import type { Lang } from './preferences';

/**
 * Переводы входят в основной бандл, без загрузки по HTTP (DECISIONS §9): язык переключается
 * офлайн и сбой загрузки не оставит на экране ключи вместо текста. Если словари вырастут
 * настолько, что начнут заметно утяжелять бандл, — вернуться к ленивым чанкам через /decision.
 */
const TRANSLATIONS: Record<Lang, Translation> = { en, ru };

@Injectable({ providedIn: 'root' })
export class BundledTranslocoLoader implements TranslocoLoader {
  getTranslation(lang: string): Observable<Translation> {
    return of(TRANSLATIONS[lang as Lang] ?? TRANSLATIONS.en);
  }
}
