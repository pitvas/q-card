import * as z from 'zod';

/**
 * Контракт ответа `GET /api/health` — общий для API и клиента.
 * База недоступна → HTTP 503 с `status: 'degraded'`, `db: 'unavailable'` (DECISIONS §8).
 */
export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  version: z.string().min(1),
  db: z.enum(['ok', 'unavailable']),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
