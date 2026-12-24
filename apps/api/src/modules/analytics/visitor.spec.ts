import { describe, expect, it } from 'vitest';
import { isRobot, visitorHash, visitorKey } from './visitor.js';

const key = visitorKey(Buffer.alloc(32, 1).toString('base64'));
const PHONE =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36';
const hash = (time: string, ip = '203.0.113.7', agent = PHONE) =>
  visitorHash(key, ip, agent, new Date(time));

describe('visitante', () => {
  it('es el mismo durante el día de Colombia y otro al siguiente', () => {
    const morning = hash('2026-12-24T05:00:00Z');
    expect(morning).toMatch(/^[0-9a-f]{32}$/);
    expect(hash('2026-12-25T04:59:59Z')).toBe(morning);
    expect(hash('2026-12-25T05:00:00Z')).not.toBe(morning);
  });

  it('cambia con la conexión, el navegador y la clave', () => {
    const time = '2026-12-24T12:00:00Z';
    const other = visitorKey(Buffer.alloc(32, 2).toString('base64'));
    const all = [
      hash(time),
      hash(time, '203.0.113.8'),
      hash(time, '203.0.113.7', 'Otro'),
      visitorHash(other, '203.0.113.7', PHONE, new Date(time)),
    ];
    expect(new Set(all).size).toBe(4);
  });

  it('reconoce robots sin confundir un celular', () => {
    for (const agent of ['', 'Googlebot/2.1', 'Mozilla/5.0 (compatible; bingbot/2.0)', 'curl/8']) {
      expect(isRobot(agent), agent).toBe(true);
    }
    expect(isRobot(PHONE)).toBe(false);
    expect(isRobot('Mozilla/5.0 (Linux; Android 11; CUBOT X50) Chrome/140 Mobile')).toBe(false);
  });
});
