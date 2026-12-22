import { NextResponse, type NextRequest } from 'next/server';
import { sketchesHidden } from '@/features/sketches/visibility';

/**
 * Se ejecuta antes de renderizar o servir nada.
 * - /bocetos: 404 sin contenido cuando HIDE_SKETCHES=true, también en navegación interna (RSC).
 * - /api: con API_PROXY_SECRET (solo en Vercel) reenvía a la API con la IP del visitante y el
 *   secreto compartido. Sin él, se usa la reescritura de next.config (desarrollo local).
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === '/api' || pathname.startsWith('/api/'))
    return forwardToApi(request, pathname + search);
  if (!sketchesHidden()) return NextResponse.next();
  return new NextResponse('No encontrado', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function forwardToApi(request: NextRequest, path: string) {
  const secret = process.env.API_PROXY_SECRET;
  const apiUrl = process.env.API_INTERNAL_URL;
  if (!secret || !apiUrl) return NextResponse.next();
  const headers = new Headers(request.headers);
  // Nunca se reenvía lo que mande el navegador en estas cabeceras.
  headers.delete('x-client-ip');
  headers.delete('x-proxy-secret');
  // En Vercel, X-Forwarded-For lo escribe la plataforma con la IP del visitante.
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (visitor) headers.set('x-client-ip', visitor);
  headers.set('x-proxy-secret', secret);
  return NextResponse.rewrite(new URL(path, apiUrl), { request: { headers } });
}

export const config = { matcher: ['/bocetos', '/bocetos/:path*', '/api', '/api/:path*'] };
