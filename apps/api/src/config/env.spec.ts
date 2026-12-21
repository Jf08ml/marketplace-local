import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const url = 'postgresql://rol:secreto@127.0.0.1:5432/base';
const valid = {
  DATABASE_URL_PUBLIC: url,
  DATABASE_URL_USER: url,
  DATABASE_URL_PLATFORM: url,
  DATABASE_URL_WORKER: url,
  DATABASE_URL_AUTH: url,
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

  it('rechaza credenciales de migración en producción', () => {
    expect(() => loadEnv({ ...valid, NODE_ENV: 'production', DATABASE_URL_OWNER: url })).toThrow(
      /migración/,
    );
  });
});
