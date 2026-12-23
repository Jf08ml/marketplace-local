import 'server-only';
import { notFound, redirect } from 'next/navigation';
import type { Organization, OrganizationSummary } from '@marketplace/contracts';
import { serverGet, type ServerResult } from '@/lib/server-api';
import { getSession, type Me } from '@/lib/session';

export interface PanelContext {
  me: Me;
  organization: Organization;
  organizations: OrganizationSummary[];
}

/**
 * Lo que necesita cada página del panel. Se llama en la página y no en un layout, porque Next no
 * vuelve a ejecutar el layout al navegar y los permisos quedarían desactualizados.
 * Devuelve `null` si la API no responde.
 */
export async function loadPanel(orgId: string): Promise<PanelContext | null> {
  const [session, organization, own] = await Promise.all([
    getSession(),
    serverGet<Organization>(`v1/orgs/${encodeURIComponent(orgId)}`),
    serverGet<{ items: OrganizationSummary[] }>('v1/orgs'),
  ]);
  if (session.status === 'signed-out') redirect('/ingresar');
  if (session.status === 'unavailable') return null;
  const current = dataOrNull(organization);
  const list = dataOrNull(own);
  if (!current || !list) return null;
  return { me: session.me, organization: current, organizations: list.items };
}

/** Datos de una sección. Sesión vencida y 404 interrumpen la página; `null` es servicio caído. */
export function dataOrNull<T>(result: ServerResult<T>): T | null {
  if (result.status === 'signed-out') redirect('/ingresar');
  // Un permiso perdido entre dos consultas se trata igual que un recurso ajeno.
  if (result.status === 'not-found' || result.status === 'forbidden') notFound();
  return result.status === 'ok' ? result.data : null;
}
