import { z } from 'zod';

const databaseUrl = z.url({ protocol: /^postgres(ql)?$/ });

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL_PUBLIC: databaseUrl,
  DATABASE_URL_USER: databaseUrl,
  DATABASE_URL_PLATFORM: databaseUrl,
  DATABASE_URL_WORKER: databaseUrl,
  DATABASE_URL_AUTH: databaseUrl,
});

export type Env = z.infer<typeof schema>;
export const ENV = Symbol('ENV');

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    // Solo nombres y motivos: nunca los valores recibidos.
    const issues = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Configuración inválida:\n${issues.join('\n')}`);
  }
  if (
    result.data.NODE_ENV === 'production' &&
    (source.DATABASE_URL_OWNER || source.DATABASE_URL_ADMIN)
  ) {
    throw new Error('Las credenciales de migración no deben estar disponibles en ejecución.');
  }
  return result.data;
}
