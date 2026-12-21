import 'server-only';
import { cookies } from 'next/headers';

export interface Me {
  id: string;
  email: string;
  fullName: string | null;
  platformAdmin: boolean;
  twoFactor: { enabled: boolean; verified: boolean };
}

/**
 * - `signed-in`: sesión válida.
 * - `signed-out`: sin cookie o la API la rechazó (401/403). Se pide iniciar sesión.
 * - `unavailable`: la API no respondió o falló. No se trata como sesión cerrada ni abierta.
 */
export type SessionState =
  { status: 'signed-in'; me: Me } | { status: 'signed-out' } | { status: 'unavailable' };

const TIMEOUT_MS = 5_000;

/**
 * Sesión actual, leída en el servidor de la web. Solo sirve para decidir qué mostrar:
 * la API vuelve a comprobarla en cada operación.
 */
export async function getSession(): Promise<SessionState> {
  const cookie = (await cookies()).toString();
  if (!cookie) return { status: 'signed-out' };
  let response: Response;
  try {
    response = await fetch(`${process.env.API_INTERNAL_URL}/api/auth/me`, {
      headers: { cookie },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // Red caída, tiempo agotado o URL mal configurada.
    return { status: 'unavailable' };
  }
  if (response.status === 401 || response.status === 403) return { status: 'signed-out' };
  if (!response.ok) return { status: 'unavailable' };
  try {
    return { status: 'signed-in', me: (await response.json()) as Me };
  } catch {
    return { status: 'unavailable' };
  }
}
