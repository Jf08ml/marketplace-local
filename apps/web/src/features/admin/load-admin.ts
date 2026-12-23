import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { dataOrNull } from '@/features/panel/load-panel';
import { serverGet } from '@/lib/server-api';
import { getSession } from '@/lib/session';

/**
 * Lectura de una página de administración. Quien no administra ve un 404; sin segundo factor va a
 * comprobarlo. La API exige lo mismo. `null`: el servicio no responde.
 */
export async function loadAdmin<T>(path: string): Promise<T | null> {
  const session = await getSession();
  if (session.status === 'signed-out') redirect('/ingresar');
  if (session.status === 'unavailable') return null;
  const { platformAdmin, twoFactor } = session.me;
  if (!platformAdmin) notFound();
  if (!twoFactor.verified) redirect('/admin/segundo-factor');
  return dataOrNull(await serverGet<T>(`v1/admin/${path}`));
}
