import type { Routes } from '@angular/router';
import { Shell } from './shell/shell';

// Экраны с тулбаром живут внутри Shell; игровые экраны (M8–M10) встанут рядом и займут весь экран.
export const routes: Routes = [
  {
    path: '',
    component: Shell,
    children: [
      {
        path: '',
        title: 'decks.title',
        loadComponent: () => import('./decks/decks-page').then((m) => m.DecksPage),
      },
      {
        path: 'settings',
        title: 'settings.title',
        loadComponent: () => import('./settings/settings-page').then((m) => m.SettingsPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
