import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { Request } from 'express';

/** IP del visitante, puesta por la web cuando reenvía /api desde Vercel. */
export const CLIENT_IP_HEADER = 'x-client-ip';
/** Secreto compartido entre la web y la API: prueba que la cabecera anterior viene de la web. */
export const PROXY_SECRET_HEADER = 'x-proxy-secret';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * IP para los límites de intentos. Solo se acepta la que indica la web si trae el secreto
 * correcto; en cualquier otro caso se usa la de la conexión (según TRUST_PROXY_HOPS).
 */
export function clientIp(request: Request, proxySecret: string | undefined): string {
  if (proxySecret) {
    const given = request.get(PROXY_SECRET_HEADER);
    const forwarded = request.get(CLIENT_IP_HEADER)?.trim();
    if (
      given &&
      forwarded &&
      isIP(forwarded) &&
      timingSafeEqual(digest(given), digest(proxySecret))
    ) {
      return forwarded;
    }
  }
  return request.ip ?? 'desconocida';
}
