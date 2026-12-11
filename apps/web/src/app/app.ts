import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterOutlet } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { HealthService } from './health/health.service';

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
      map(({ status, version }) => `API: ${status} (${version})`),
      catchError(() => of('API: unavailable')),
    ),
    { initialValue: 'API: checking…' },
  );
}
