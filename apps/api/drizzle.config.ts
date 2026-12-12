import { defineConfig } from 'drizzle-kit';

// Миграции применяются по прямой (unpooled) строке Neon — так советует Neon для Drizzle Kit.
// generate к базе не подключается, поэтому локально строка не нужна.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED ?? '' },
});
