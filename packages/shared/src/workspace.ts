import * as z from 'zod';

/** Токен устройства: 32 случайных байта в base64url без `=` (DECISIONS §4). */
export const DEVICE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const deviceTokenSchema = z.string().regex(DEVICE_TOKEN_PATTERN);

/** `POST /api/workspaces` → 201: новое гостевое пространство и токен этого устройства. */
export const createWorkspaceResponseSchema = z.object({ token: deviceTokenSchema });
export type CreateWorkspaceResponse = z.infer<typeof createWorkspaceResponseSchema>;

/** `GET /api/workspaces/current` → 200: пространство, к которому привязан токен. */
export const currentWorkspaceResponseSchema = z.object({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
});
export type CurrentWorkspaceResponse = z.infer<typeof currentWorkspaceResponseSchema>;

/**
 * Тело ответа 401. `missing_token` — нет заголовка или он не в формате `Bearer <токен>`;
 * `workspace_not_found` — токен неизвестен (устройство или всё пространство удалено, DECISIONS §8).
 */
export const AUTH_ERROR_CODES = ['missing_token', 'workspace_not_found'] as const;
export const authErrorSchema = z.object({
  code: z.enum(AUTH_ERROR_CODES),
  message: z.string(),
});
export type AuthError = z.infer<typeof authErrorSchema>;
