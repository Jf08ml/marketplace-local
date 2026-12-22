import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { clientIp } from './client-ip.js';

const SECRET = 'a'.repeat(40);

function request(headers: Record<string, string>, ip = '10.0.0.5'): Request {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return { ip, get: (name: string) => lower[name.toLowerCase()] } as unknown as Request;
}

describe('clientIp', () => {
  it('usa la IP de la conexión si no hay secreto configurado', () => {
    const req = request({ 'x-client-ip': '203.0.113.7', 'x-proxy-secret': SECRET });
    expect(clientIp(req, undefined)).toBe('10.0.0.5');
  });

  it('acepta la IP de la web con el secreto correcto', () => {
    const req = request({ 'x-client-ip': '203.0.113.7', 'x-proxy-secret': SECRET });
    expect(clientIp(req, SECRET)).toBe('203.0.113.7');
  });

  it('acepta IPv6', () => {
    const req = request({ 'x-client-ip': '2001:db8::1', 'x-proxy-secret': SECRET });
    expect(clientIp(req, SECRET)).toBe('2001:db8::1');
  });

  it.each([
    ['sin secreto', { 'x-client-ip': '203.0.113.7' }],
    ['con secreto equivocado', { 'x-client-ip': '203.0.113.7', 'x-proxy-secret': 'b'.repeat(40) }],
    ['con secreto más corto', { 'x-client-ip': '203.0.113.7', 'x-proxy-secret': 'a' }],
    [
      'con un valor que no es IP',
      { 'x-client-ip': '203.0.113.7, 1.1.1.1', 'x-proxy-secret': SECRET },
    ],
  ])('ignora la cabecera %s', (_label, headers) => {
    expect(clientIp(request(headers), SECRET)).toBe('10.0.0.5');
  });
});
