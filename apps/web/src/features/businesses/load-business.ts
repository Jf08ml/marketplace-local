import 'server-only';
import type { Business, Category, City, Neighborhood, ServiceType } from '@marketplace/contracts';
import { dataOrNull, type PanelContext } from '@/features/panel/load-panel';
import { serverGet } from '@/lib/server-api';

export interface Place {
  id: string;
  name: string;
  slug: string;
  neighborhoods: Neighborhood[];
}

/** `null`: el servicio no responde. Ajeno o inexistente termina en 404. */
export async function loadBusiness(panel: PanelContext, businessId: string) {
  return dataOrNull(
    await serverGet<Business>(
      `v1/orgs/${panel.organization.id}/businesses/${encodeURIComponent(businessId)}`,
    ),
  );
}

export async function loadCategories(): Promise<Category[] | null> {
  return dataOrNull(await serverGet<{ items: Category[] }>('v1/public/categories'))?.items ?? null;
}

export async function loadServiceTypes(): Promise<ServiceType[] | null> {
  const result = await serverGet<{ items: ServiceType[] }>('v1/public/service-types');
  return dataOrNull(result)?.items ?? null;
}

/** Ciudades donde opera el marketplace, con sus barrios. Hoy es una. */
export async function loadPlaces(): Promise<Place[] | null> {
  const cities = dataOrNull(await serverGet<{ items: City[] }>('v1/public/cities'));
  if (!cities) return null;
  const places = await Promise.all(
    cities.items
      .filter((city) => city.isActive)
      .map(async ({ id, name, slug }) => {
        const result = await serverGet<{ items: Neighborhood[] }>(
          `v1/public/cities/${slug}/neighborhoods`,
        );
        const neighborhoods = dataOrNull(result);
        return neighborhoods && { id, name, slug, neighborhoods: neighborhoods.items };
      }),
  );
  return places.every((place) => place !== null) ? places : null;
}
