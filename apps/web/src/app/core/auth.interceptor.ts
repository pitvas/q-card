import { HttpErrorResponse, type HttpInterceptorFn, type HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { authErrorSchema } from '@q-card/shared';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { SessionService } from './session.service';

/** Маршруты API без токена: здоровье и создание пространства. */
function needsToken(request: HttpRequest<unknown>): boolean {
  const prefix = `${environment.apiBaseUrl}/api/`;
  if (!request.url.startsWith(prefix)) return false;
  const path = request.url.slice(prefix.length).split('?')[0];
  return !(path === 'health' || (path === 'workspaces' && request.method === 'POST'));
}

const withToken = (request: HttpRequest<unknown>, token: string) =>
  request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });

/** Сервер не знает токен: пространство или устройство удалено (DECISIONS §8). */
function isWorkspaceNotFound(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 401) return false;
  const body = authErrorSchema.safeParse(error.error);
  return body.success && body.data.code === 'workspace_not_found';
}

/**
 * Токен устройства в каждом запросе к API (DECISIONS §4). На `401 workspace_not_found` токен
 * забывается, создаётся новое пространство и запрос повторяется один раз. `missing_token` —
 * ошибка клиента, токен не трогаем. Сообщение пользователю и очистка локальной копии — M12.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!needsToken(request)) return next(request);
  const session = inject(SessionService);
  return from(session.token()).pipe(
    switchMap((token) =>
      next(withToken(request, token)).pipe(
        catchError((error: unknown) => {
          if (!isWorkspaceNotFound(error)) return throwError(() => error);
          return from(session.reset(token)).pipe(
            switchMap(() => from(session.token())),
            switchMap((fresh) => next(withToken(request, fresh))),
          );
        }),
      ),
    ),
  );
};
