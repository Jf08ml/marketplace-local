import 'server-only';
import { cookies } from 'next/headers';

/**
 * - `signed-out`: sin cookie o sesión rechazada (401).
 * - `not-found`: no existe o es de otra organización; la API no distingue los casos (CA-05).
 * - `unavailable`: la API no respondió o falló. No equivale a una sesión cerrada.
 */
export type ServerResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'signed-out' }
  | { status: 'forbidden' }
  | { status: 'not-found' }
  | { status: 'unavailable' };

const TIMEOUT_MS = 5_000;

/** Lectura desde el servidor de la web con la sesión del visitante. Nunca se guarda en caché. */
export async function serverGet<T>(path: string): Promise<ServerResult<T>> {
  const cookie = (await cookies()).toString();
  if (!cookie) return { status: 'signed-out' };
  let response: Response;
  try {
    response = await fetch(`${process.env.API_INTERNAL_URL}/api/${path}`, {
      headers: { cookie },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // Red caída, tiempo agotado o URL mal configurada.
    return { status: 'unavailable' };
  }
  if (response.status === 401) return { status: 'signed-out' };
  if (response.status === 403) return { status: 'forbidden' };
  if (response.status === 404) return { status: 'not-found' };
  if (!response.ok) return { status: 'unavailable' };
  try {
    return { status: 'ok', data: (await response.json()) as T };
  } catch {
    return { status: 'unavailable' };
  }
}
