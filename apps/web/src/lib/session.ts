import 'server-only';
import { serverGet } from './server-api';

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

/**
 * Sesión actual, leída en el servidor de la web. Solo sirve para decidir qué mostrar:
 * la API vuelve a comprobarla en cada operación.
 */
export async function getSession(): Promise<SessionState> {
  const result = await serverGet<Me>('auth/me');
  if (result.status === 'ok') return { status: 'signed-in', me: result.data };
  if (result.status === 'signed-out' || result.status === 'forbidden')
    return { status: 'signed-out' };
  return { status: 'unavailable' };
}
