import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startNext } from './next-server';

// API simulada: devuelve las cabeceras que recibe.
let echo: Server;
let echoUrl: string;
const received: { url?: string; headers: IncomingHttpHeaders }[] = [];

beforeAll(async () => {
  echo = createServer((req, res) => {
    received.push({ url: req.url, headers: req.headers });
    res.setHeader('content-type', 'application/json');
    res.setHeader('set-cookie', 'prueba=1; Path=/; HttpOnly');
    res.end(JSON.stringify({ ok: true }));
  });
  await new Promise<void>((resolve) => echo.listen(0, '127.0.0.1', resolve));
  echoUrl = `http://127.0.0.1:${(echo.address() as { port: number }).port}`;
});
afterAll(() => new Promise<void>((resolve) => echo.close(() => resolve())));

const SECRET = 'secreto-compartido-de-prueba-0123456789';

describe('con API_PROXY_SECRET (Vercel)', () => {
  let server: Awaited<ReturnType<typeof startNext>>;
  beforeAll(async () => {
    server = await startNext({ API_INTERNAL_URL: echoUrl, API_PROXY_SECRET: SECRET });
  });
  afterAll(() => server?.stop());

  it('reenvía a la API con la IP del visitante y el secreto, sin aceptar los del navegador', async () => {
    received.length = 0;
    const response = await fetch(`${server.base}/api/auth/login?x=1`, {
      method: 'POST',
      headers: {
        origin: 'https://web.example',
        'content-type': 'application/json',
        'x-forwarded-for': '203.0.113.9, 10.0.0.1',
        'x-client-ip': '1.2.3.4',
        'x-proxy-secret': 'falso',
      },
      body: JSON.stringify({ a: 1 }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toContain('prueba=1');
    const call = received.at(-1)!;
    expect(call.url).toBe('/api/auth/login?x=1');
    expect(call.headers['x-client-ip']).toBe('203.0.113.9');
    expect(call.headers['x-proxy-secret']).toBe(SECRET);
    expect(call.headers.origin).toBe('https://web.example');
  });

  it('sin X-Forwarded-For usa la IP de la conexión, no la del navegador', async () => {
    received.length = 0;
    await fetch(`${server.base}/api/auth/me`, { headers: { 'x-client-ip': '1.2.3.4' } });
    const call = received.at(-1)!;
    // Next.js completa X-Forwarded-For con la IP de la conexión.
    expect(call.headers['x-client-ip']).toBe('127.0.0.1');
    expect(call.headers['x-proxy-secret']).toBe(SECRET);
  });
});
