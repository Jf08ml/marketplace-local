import 'server-only';
import { cache } from 'react';
import type {
  Category,
  City,
  NearbyResults,
  Neighborhood,
  PublicBusiness,
  PublicListing,
  PublicListingList,
  PublicPages,
  SearchResults,
  SearchSites,
} from '@marketplace/contracts';
import { publicGet, publicPost } from '@/lib/public-api';
import type { NearSearch } from './near';
import { distinctNames } from './search-filters';

const CATALOG_SECONDS = 300;

/** Lo que no puede ser un identificador es un 404, sin preguntar a la API. */
const isSlug = (value: string) => /^[a-z0-9-]{1,200}$/.test(value);

// `cache` evita repetir la lectura entre los metadatos y la página, dentro de una misma visita.
export const loadListing = cache(async (slug: string) =>
  isSlug(slug) ? publicGet<PublicListing>(`listings/${slug}`) : null,
);
export const loadBusiness = cache(async (slug: string) =>
  isSlug(slug) ? publicGet<PublicBusiness>(`businesses/${slug}`) : null,
);

export async function loadListings(filters: Record<string, string>): Promise<PublicListingList> {
  const list = Object.values(filters).every(isSlug)
    ? await publicGet<PublicListingList>(`listings?${new URLSearchParams(filters)}`)
    : null;
  return list ?? { items: [], nextCursor: null };
}

/** Los filtros ya vienen comprobados por `readSearch`. */
export async function searchListings(filters: Record<string, string>): Promise<SearchResults> {
  const results = await publicGet<SearchResults>(`search?${new URLSearchParams(filters)}`);
  return results ?? { items: [], nextCursor: null };
}

/** Los precios viajan como texto en la dirección; la API los convierte también en el cuerpo. */
const withNear = (filters: Record<string, string>, search: NearSearch | null) => ({
  ...filters,
  ...(search && { near: search.near, radiusKm: search.radiusKm, order: search.order }),
});
export async function searchNearby(
  filters: Record<string, string>,
  search: NearSearch,
): Promise<NearbyResults> {
  const results = await publicPost<NearbyResults>('search/nearby', withNear(filters, search));
  return results ?? { items: [], nextCursor: null, hasDistances: false };
}
export async function searchSites(
  input: Record<string, string>,
  search: NearSearch | null,
): Promise<SearchSites> {
  // El mapa no tiene páginas.
  const filters = Object.fromEntries(Object.entries(input).filter(([name]) => name !== 'cursor'));
  const results = await publicPost<SearchSites>('search/sites', withNear(filters, search));
  return results ?? { sites: [], withoutSite: 0 };
}

/** Ciudades donde opera el marketplace. */
export const loadCities = cache(async () => {
  const cities = await publicGet<{ items: City[] }>('cities', CATALOG_SECONDS);
  return (cities?.items ?? []).filter((city) => city.isActive);
});
export const loadCategories = cache(async () => {
  const categories = await publicGet<{ items: Category[] }>('categories', CATALOG_SECONDS);
  return categories?.items ?? [];
});

/** Categorías con publicaciones en la ciudad. Son una ayuda: si fallan, no hay ninguna. */
export async function loadCategoriesWithListings(city: string): Promise<string[]> {
  const pages = await publicGet<PublicPages>('pages', CATALOG_SECONDS).catch(() => null);
  return (pages?.categories ?? [])
    .filter((item) => item.city === city)
    .map((item) => item.category);
}

/** Con nombres que se distinguen entre sí. */
export async function loadNeighborhoods(city: string): Promise<Neighborhood[]> {
  const path = `cities/${city}/neighborhoods`;
  const list = await publicGet<{ items: Neighborhood[] }>(path, CATALOG_SECONDS);
  return distinctNames(list?.items ?? []);
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Posición en una lista, de `?desde=`. Un valor inventado se ignora. */
export const readCursor = (value: string | string[] | undefined) =>
  typeof value === 'string' && UUID.test(value) ? value : null;
