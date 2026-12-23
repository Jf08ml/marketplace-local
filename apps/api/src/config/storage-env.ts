import { z } from 'zod';

const schema = z.object({
  /** Dirección de la API S3, sin el bucket. */
  S3_ENDPOINT: z.url({ protocol: /^https?$/ }).transform((value) => value.replace(/\/+$/, '')),
  S3_REGION: z.string().min(1).default('auto'),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_BUCKET_PRIVATE: z.string().min(3),
  S3_BUCKET_PUBLIC: z.string().min(3),
  /** Dirección desde la que cualquiera lee el bucket público. */
  S3_PUBLIC_URL: z.url({ protocol: /^https?$/ }).transform((value) => value.replace(/\/+$/, '')),
});

export type StorageEnv = z.infer<typeof schema>;

/**
 * El almacenamiento es opcional: sin él todo funciona menos subir imágenes. Configurarlo a medias
 * es un error. Las variables vacías cuentan como ausentes, porque Compose las entrega así.
 */
export function loadStorageEnv(source: NodeJS.ProcessEnv): StorageEnv | null {
  const given = Object.fromEntries(
    Object.keys(schema.shape).flatMap((name) => (source[name] ? [[name, source[name]]] : [])),
  );
  if (!Object.keys(given).some((name) => name !== 'S3_REGION')) return null;
  const result = schema.safeParse(given);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
    throw new Error(`Configuración inválida del almacenamiento: ${names.join(', ')}`);
  }
  if (result.data.S3_BUCKET_PRIVATE === result.data.S3_BUCKET_PUBLIC) {
    throw new Error('Los archivos privados y públicos necesitan buckets distintos.');
  }
  return result.data;
}
