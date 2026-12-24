import { createHmac, hkdfSync } from 'node:crypto';

/** Clave propia, derivada de la principal: no hace falta otro secreto por ambiente. */
export const visitorKey = (secret: string): Buffer =>
  Buffer.from(hkdfSync('sha256', Buffer.from(secret, 'base64'), '', 'visitor-hash', 32));

const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' });

/**
 * Representa a un visitante durante un día (hora de Colombia). Sirve para descartar repeticiones,
 * no para seguir personas: al día siguiente es otro y sin la clave no se puede reconstruir.
 */
export function visitorHash(key: Buffer, ip: string, userAgent: string, now = new Date()): string {
  return createHmac('sha256', key)
    .update([day.format(now), ip, userAgent].join('\n'))
    .digest('hex')
    .slice(0, 32);
}

/**
 * Robots que se identifican como tales. Sin navegador declarado tampoco es una visita. CUBOT es una
 * marca de celulares.
 */
export const isRobot = (userAgent: string) =>
  !userAgent ||
  /(?<!cu)bot\b|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|curl|wget|python-/i.test(
    userAgent,
  );
