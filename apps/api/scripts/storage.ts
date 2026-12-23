import { AwsClient } from 'aws4fetch';
import { loadStorageEnv } from '../src/config/storage-env.js';

/**
 * Prepara los dos buckets del S3 local. Repetirlo no cambia nada. En la nube se configuran en el
 * panel del proveedor (deploy/staging/README.md).
 */
export async function setupLocalStorage(source: NodeJS.ProcessEnv = process.env): Promise<void> {
  const env = loadStorageEnv(source);
  if (!env) throw new Error('Faltan las variables S3_* en .env (ver .env.example).');
  if (!['127.0.0.1', 'localhost'].includes(new URL(env.S3_ENDPOINT).hostname)) {
    throw new Error('Este script solo prepara el almacenamiento local.');
  }
  const client = new AwsClient({
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    region: env.S3_REGION,
    service: 's3',
  });
  const put = async (path: string, body?: string, allowed?: number) => {
    const response = await client.fetch(`${env.S3_ENDPOINT}/${path}`, { method: 'PUT', body });
    const text = await response.text();
    if (!response.ok && response.status !== allowed) {
      throw new Error(`El almacenamiento respondió ${response.status} en ${path}: ${text}`);
    }
  };
  // 409: el bucket ya existe.
  await put(env.S3_BUCKET_PRIVATE, undefined, 409);
  await put(env.S3_BUCKET_PUBLIC, undefined, 409);
  await put(
    `${env.S3_BUCKET_PUBLIC}?policy`,
    JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: '*',
          Action: 's3:GetObject',
          Resource: `arn:aws:s3:::${env.S3_BUCKET_PUBLIC}/*`,
        },
      ],
    }),
  );
}
