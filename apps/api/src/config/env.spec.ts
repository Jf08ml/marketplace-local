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
    const env = loadWorkerEnv({ DATABASE_URL_WORKER: url, NODE_ENV: 'production' });
    expect(env).toEqual({ NODE_ENV: 'production', LOG_LEVEL: 'info', DATABASE_URL_WORKER: url });
    expect(() =>
      loadWorkerEnv({ ...env, NODE_ENV: 'production', DATABASE_URL_OWNER: url }),
    ).toThrow(/migración/);
  });
});
