import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

interface Window {
  count: number;
  resetAt: number;
}

/**
 * Límite de intentos en memoria. Basta con una instancia de la API; si se ejecutan varias,
 * cada una cuenta por separado y habrá que mover el contador a PostgreSQL.
 */
@Injectable()
export class RateLimiter {
  private readonly windows = new Map<string, Window>();

  /** Lanza 429 cuando alguna de las claves superó su límite. */
  consume(rules: { key: string; limit: number; windowMs: number }[], now = Date.now()): void {
    if (this.windows.size > 50_000) this.prune(now);
    let retryAfter = 0;
    for (const { key, limit, windowMs } of rules) {
      let window = this.windows.get(key);
      if (!window || window.resetAt <= now) {
        window = { count: 0, resetAt: now + windowMs };
        this.windows.set(key, window);
      }
      window.count += 1;
      if (window.count > limit) retryAfter = Math.max(retryAfter, window.resetAt - now);
    }
    if (retryAfter) {
      throw new HttpException(
        {
          message: 'Demasiados intentos. Espera unos minutos.',
          retryAfter: Math.ceil(retryAfter / 1000),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Para contar solo fallos: comprueba sin sumar. Se combina con `consume` al fallar. */
  check(rules: { key: string; limit: number }[], now = Date.now()): void {
    for (const { key, limit } of rules) {
      const window = this.windows.get(key);
      if (window && window.resetAt > now && window.count >= limit) {
        throw new HttpException(
          {
            message: 'Demasiados intentos. Espera unos minutos.',
            retryAfter: Math.ceil((window.resetAt - now) / 1000),
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
  }

  private prune(now: number): void {
    for (const [key, window] of this.windows) if (window.resetAt <= now) this.windows.delete(key);
  }
}
