import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterOutlet } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { HealthService } from './health/health.service';

/** SHA коммита сокращается до 7 символов, как в GitHub; `dev` остаётся как есть. */
function shortVersion(version: string): string {
  return /^[0-9a-f]{40}$/.test(version) ? version.slice(0, 7) : version;
}

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly health = inject(HealthService);

  protected readonly apiStatus = toSignal(
    this.health.check().pipe(
      map(({ db, version }) => `API: ok, DB: ${db} (${shortVersion(version)})`),
      catchError(() => of('API: unavailable')),
    ),
    { initialValue: 'API: checking…' },
  );
}
