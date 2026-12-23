import { describe, expect, it } from 'vitest';
import { loadEnv, loadWorkerEnv } from './env.js';

const url = 'postgresql://rol:secreto@127.0.0.1:5432/base';
const valid = {
  DATABASE_URL_PUBLIC: url,
  DATABASE_URL_USER: url,
  DATABASE_URL_PLATFORM: url,
  DATABASE_URL_WORKER: url,
  DATABASE_URL_AUTH: url,
  AUTH_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  SMTP_URL: 'smtp://127.0.0.1:1025',
  MAIL_FROM: 'Marketplace <no-responder@example.test>',
};

describe('loadEnv', () => {
  it('aplica valores predeterminados', () => {
    expect(loadEnv(valid)).toMatchObject({ NODE_ENV: 'development', API_PORT: 4000 });
  });

  it('indica qué variable falta sin mostrar valores', () => {
    const load = () => loadEnv({ ...valid, DATABASE_URL_USER: 'secreto-mal-escrito' });
    expect(load).toThrow(/DATABASE_URL_USER/);
    expect(load).not.toThrow(/secreto-mal-escrito/);
  });

  it('rechaza una clave de cifrado de otro tamaño', () => {
    expect(() => loadEnv({ ...valid, AUTH_ENCRYPTION_KEY: 'YWJj' })).toThrow(/AUTH_ENCRYPTION_KEY/);
  });

  it('exige https para la web en producción', () => {
    expect(() => loadEnv({ ...valid, NODE_ENV: 'production' })).toThrow(/https/);
  });

  it('rechaza credenciales de migración en producción', () => {
    expect(() =>
      loadEnv({
        ...valid,
        NODE_ENV: 'production',
        WEB_ORIGIN: 'https://x.test',
        DATABASE_URL_OWNER: url,
      }),
    ).toThrow(/migración/);
  });
});

describe('worker', () => {
  it('va dentro de la API en desarrollo, y en los demás ambientes solo si se pide', () => {
    const production = { ...valid, NODE_ENV: 'production', WEB_ORIGIN: 'https://x.test' };
    expect(loadEnv(valid).WORKER_IN_API).toBe(true);
    expect(loadEnv({ ...valid, WORKER_IN_API: 'false' }).WORKER_IN_API).toBe(false);
    expect(loadEnv(production).WORKER_IN_API).toBe(false);
    expect(loadEnv({ ...production, WORKER_IN_API: 'true' }).WORKER_IN_API).toBe(true);
  });

  it('como proceso aparte solo necesita su credencial, y nunca las de migración', () => {
    const source = { DATABASE_URL_WORKER: url, NODE_ENV: 'production' };
    expect(loadWorkerEnv(source)).toEqual({ ...source, LOG_LEVEL: 'info', STORAGE: null });
    expect(() => loadWorkerEnv({ ...source, DATABASE_URL_OWNER: url })).toThrow(/migración/);
  });
});

describe('almacenamiento', () => {
  const storage = {
    S3_ENDPOINT: 'https://s3.example.test/',
    S3_ACCESS_KEY_ID: 'id',
    S3_SECRET_ACCESS_KEY: 'clave-secreta',
    S3_BUCKET_PRIVATE: 'privado',
    S3_BUCKET_PUBLIC: 'publico',
    S3_PUBLIC_URL: 'https://media.example.test',
  };

  it('es opcional, también con las variables vacías que entrega Compose', () => {
    expect(loadEnv(valid).STORAGE).toBeNull();
    expect(loadEnv({ ...valid, S3_ENDPOINT: '', S3_BUCKET_PUBLIC: '' }).STORAGE).toBeNull();
  });

  it('se acepta completo', () => {
    expect(loadEnv({ ...valid, ...storage }).STORAGE).toEqual({
      ...storage,
      S3_ENDPOINT: 'https://s3.example.test',
      S3_REGION: 'auto',
    });
  });

  it('a medias es un error que no muestra valores', () => {
    const load = () => loadEnv({ ...valid, ...storage, S3_PUBLIC_URL: '' });
    expect(load).toThrow(/S3_PUBLIC_URL/);
    expect(load).not.toThrow(/clave-secreta/);
  });

  it('exige buckets distintos para lo privado y lo público', () => {
    const load = () => loadEnv({ ...valid, ...storage, S3_BUCKET_PUBLIC: 'privado' });
    expect(load).toThrow(/distintos/);
  });
});
