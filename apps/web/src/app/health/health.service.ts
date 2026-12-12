import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { healthResponseSchema, type HealthResponse } from '@q-card/shared';
import { catchError, map, of, throwError, type Observable } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly http = inject(HttpClient);

  /**
   * Запрашивает статус API и проверяет ответ общей Zod-схемой.
   * 503 — API работает, но база недоступна: тело ответа то же (DECISIONS §8).
   */
  check(): Observable<HealthResponse> {
    return this.http.get<unknown>(`${environment.apiBaseUrl}/api/health`).pipe(
      catchError((error: unknown) =>
        error instanceof HttpErrorResponse && error.status === 503
          ? of(error.error)
          : throwError(() => error),
      ),
      map((body) => healthResponseSchema.parse(body)),
    );
  }
}
