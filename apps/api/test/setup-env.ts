import { databaseName, withDatabase } from '../scripts/database.js';

try {
  process.loadEnvFile(new URL('../../../.env', import.meta.url));
} catch (error) {
  // En integración continua las variables ya vienen del ambiente.
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

for (const [name, value] of Object.entries(process.env)) {
  if (!name.startsWith('DATABASE_URL_') || !value) continue;
  const url = new URL(value);
  if (databaseName(url) !== 'marketplace_test') {
    process.env[name] = withDatabase(url, 'marketplace_test').href;
  }
}
// Buckets propios: las pruebas no tocan las imágenes de desarrollo.
for (const name of ['S3_BUCKET_PRIVATE', 'S3_BUCKET_PUBLIC']) {
  const bucket = process.env[name];
  if (bucket && !bucket.endsWith('-test')) process.env[name] = `${bucket}-test`;
}
if (process.env.S3_ENDPOINT) {
  process.env.S3_PUBLIC_URL = `${process.env.S3_ENDPOINT}/${process.env.S3_BUCKET_PUBLIC}`;
}
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
