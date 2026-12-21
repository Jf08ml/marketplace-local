import { describe, expect, it } from 'vitest';
import { RateLimiter } from './rate-limiter.js';

describe('RateLimiter', () => {
  it('bloquea al superar el límite y se reinicia con la ventana', () => {
    const limiter = new RateLimiter();
    const rule = [{ key: 'login:a', limit: 2, windowMs: 1000 }];
    limiter.consume(rule, 0);
    limiter.consume(rule, 10);
    expect(() => limiter.consume(rule, 20)).toThrow(/Demasiados/);
    expect(() => limiter.consume(rule, 1000)).not.toThrow();
  });

  it('cuenta cada clave por separado', () => {
    const limiter = new RateLimiter();
    limiter.consume([{ key: 'a', limit: 1, windowMs: 1000 }], 0);
    expect(() => limiter.consume([{ key: 'b', limit: 1, windowMs: 1000 }], 0)).not.toThrow();
  });

  it('check no suma intentos y bloquea cuando ya se alcanzó el límite', () => {
    const limiter = new RateLimiter();
    const rule = [{ key: '2fa:a', limit: 2, windowMs: 1000 }];
    limiter.check(rule, 0);
    limiter.check(rule, 0);
    limiter.consume(rule, 0);
    limiter.consume(rule, 0);
    expect(() => limiter.check(rule, 10)).toThrow(/Demasiados/);
    expect(() => limiter.check(rule, 1000)).not.toThrow();
  });
});
