import { NextResponse } from 'next/server';
import { sketchesHidden } from '@/features/sketches/visibility';

/**
 * Oculta /bocetos antes de renderizar o servir nada, incluidas las páginas estáticas y la
 * navegación interna de Next.js (RSC). La respuesta 404 no lleva contenido de los bocetos.
 */
export function proxy() {
  if (!sketchesHidden()) return NextResponse.next();
  return new NextResponse('No encontrado', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export const config = { matcher: ['/bocetos', '/bocetos/:path*'] };
