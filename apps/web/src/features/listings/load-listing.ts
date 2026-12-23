import 'server-only';
import type { BusinessSummary, Listing } from '@marketplace/contracts';
import { dataOrNull, type PanelContext } from '@/features/panel/load-panel';
import { serverGet } from '@/lib/server-api';

/** `null`: el servicio no responde. Ajena o inexistente termina en 404. */
export async function loadListing(panel: PanelContext, listingId: string) {
  return dataOrNull(
    await serverGet<Listing>(
      `v1/orgs/${panel.organization.id}/listings/${encodeURIComponent(listingId)}`,
    ),
  );
}

/** Negocios sin archivar. */
export async function loadBusinesses(panel: PanelContext): Promise<BusinessSummary[] | null> {
  const result = await serverGet<{ items: BusinessSummary[] }>(
    `v1/orgs/${panel.organization.id}/businesses`,
  );
  return dataOrNull(result)?.items ?? null;
}
