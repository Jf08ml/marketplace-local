import { z } from 'zod';
import { loadStorageEnv, type StorageEnv } from './storage-env.js';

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
  /** Origen de la web: único autorizado a enviar cambios con la cookie de sesión. */
  WEB_ORIGIN: z.url().default('http://localhost:3000'),
  /** 32 bytes en Base64. Cifra los secretos del segundo factor. */
  AUTH_ENCRYPTION_KEY: z
    .base64()
    .refine((value) => Buffer.from(value, 'base64').length === 32, 'debe tener 32 bytes'),
  SMTP_URL: z.url({ protocol: /^smtps?$/ }),
  MAIL_FROM: z.string().min(3),
  /** Proxies delante de la API (balanceador, web). Define qué IP usa el límite de intentos. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  /**
   * Secreto que comparte con la web cuando esta reenvía /api desde otro servidor (Vercel).
   * Con él, la API acepta la IP del visitante que indica la web. Sin él, usa la de la conexión.
   */
  PROXY_SHARED_SECRET: z.string().min(32).optional(),
  /**
   * Procesa las tareas dentro de la API: desarrollo y staging. En producción el worker es un
   * proceso aparte (`dist/worker.js`).
   */
  WORKER_IN_API: z.stringbool().optional(),
  /**
   * Solo staging: correos completos o dominios (@ejemplo.com) separados por comas.
   * Si está definida, no se envía correo a nadie más (documento 03, §17).
   */
  MAIL_ALLOWED_RECIPIENTS: z
    .string()
    .optional()
    .transform((value) =>
      value
        ?.split(',')
        .map((entry) => entry.trim().toLowerCase())
        .filter(Boolean),
    ),
});

/** El worker aparte no recibe las demás credenciales. */
const workerSchema = schema.pick({ NODE_ENV: true, LOG_LEVEL: true, DATABASE_URL_WORKER: true });

interface WithStorage {
  /** `null` si no hay almacenamiento: subir imágenes no está disponible. */
  STORAGE: StorageEnv | null;
}
export type Env = z.infer<typeof schema> & WithStorage & { WORKER_IN_API: boolean };
export type WorkerEnv = z.infer<typeof workerSchema> & WithStorage;
export const ENV = Symbol('ENV');

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const env = parse(schema, source);
  if (env.NODE_ENV === 'production' && !env.WEB_ORIGIN.startsWith('https://')) {
    throw new Error('WEB_ORIGIN debe usar https en producción.');
  }
  return {
    ...env,
    WORKER_IN_API: env.WORKER_IN_API ?? env.NODE_ENV === 'development',
    STORAGE: loadStorageEnv(source),
  };
}

export function loadWorkerEnv(source: NodeJS.ProcessEnv = process.env): WorkerEnv {
  return { ...parse(workerSchema, source), STORAGE: loadStorageEnv(source) };
}

function parse<T extends { NODE_ENV: string }>(target: z.ZodType<T>, source: NodeJS.ProcessEnv): T {
  const result = target.safeParse(source);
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
