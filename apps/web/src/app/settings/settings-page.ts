import { Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-settings-page',
  imports: [TranslocoPipe],
  template: `<h1>{{ 'settings.title' | transloco }}</h1>`,
})
export class SettingsPage {}
