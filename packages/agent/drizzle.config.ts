import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  // Só o `db:migrate` conecta no banco; o `db:generate` ignora isto.
  // Local: DATABASE_URL vem do .env da raiz. Cloud SQL: a mesma variável, outro valor.
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
