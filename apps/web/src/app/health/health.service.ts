import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { healthResponseSchema, type HealthResponse } from '@q-card/shared';
import { map, type Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly http = inject(HttpClient);

  /** Запрашивает статус API и проверяет ответ общей Zod-схемой. */
  check(): Observable<HealthResponse> {
    return this.http
      .get<unknown>('/api/health')
      .pipe(map((body) => healthResponseSchema.parse(body)));
  }
}
