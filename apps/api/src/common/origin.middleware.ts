import type { NextFunction, Request, Response } from 'express';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Protección CSRF: una petición que modifica datos solo se acepta desde la web propia.
 * Sin cabecera Origin se acepta únicamente si no trae cookies (clientes sin navegador).
 */
export function originGuard(webOrigin: string) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (SAFE.has(request.method)) return next();
    const origin = request.get('origin');
    const allowed = origin ? origin === webOrigin : !request.headers.cookie;
    if (allowed) return next();
    response.status(403).type('application/problem+json').send({
      type: 'about:blank',
      title: 'Forbidden',
      status: 403,
      detail: 'Origen no permitido.',
      requestId: request.id,
    });
  };
}
