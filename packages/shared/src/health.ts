import * as z from 'zod';

/** Контракт ответа `GET /api/health` — общий для API и клиента. */
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  version: z.string().min(1),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
