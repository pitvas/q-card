import { Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** Главный экран. Список колод появится в M5. */
@Component({
  selector: 'app-decks-page',
  imports: [TranslocoPipe],
  templateUrl: './decks-page.html',
})
export class DecksPage {}
