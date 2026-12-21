import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { DatabaseService } from '../src/database/database.service.js';

let app: NestExpressApplication;
let base: string;

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
});

afterAll(() => app?.close());

describe('API', () => {
  it('responde cuando las cinco conexiones funcionan', async () => {
    const response = await fetch(`${base}/api/health/ready`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
    expect(response.headers.get('x-request-id')).toBeTruthy();
    expect(response.headers.has('x-powered-by')).toBe(false);
  });

  it('no revela la causa cuando falla la base de datos', async () => {
    const database = app.get(DatabaseService);
    vi.spyOn(database, 'checkConnections').mockRejectedValueOnce(new Error('clave secreta'));
    const response = await fetch(`${base}/api/health/ready`);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('secreta');
  });

  it('usa problem+json para rutas inexistentes', async () => {
    const response = await fetch(`${base}/api/no-existe`);
    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toContain('application/problem+json');
    expect(await response.json()).toMatchObject({ status: 404, requestId: expect.any(String) });
  });
});
