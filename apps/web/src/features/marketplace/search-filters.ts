import type { Category, City, Neighborhood, SearchListingsInput } from '@marketplace/contracts';
import { AVAILABILITY_LABELS } from '@/features/listings/labels';

const TYPES = { PRODUCT: 'Solo productos', SERVICE: 'Solo servicios' };
export const TYPE_OPTIONS = Object.entries(TYPES);
export const AVAILABILITY_OPTIONS = Object.entries(AVAILABILITY_LABELS);

export const MAX_SEARCH_LENGTH = 100;
const MAX_PRICE = 9_999_999_999;
const CURSOR = /^\d{1,3}\.\d{6}_[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export type SearchParams = Record<string, string | string[] | undefined>;
export interface Catalogs {
  city: City;
  categories: Category[];
  neighborhoods: Neighborhood[];
}
/** Un filtro puesto, con su nombre en la dirección y lo que se le muestra a la persona. */
export interface ActiveFilter {
  name: string;
  value: string;
  label: string;
}

export const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() ?? '';

/** «20.000», «$ 20.000» y «20000» son lo mismo. `undefined`: vacío; `null`: no se entiende. */
export function readPrice(text: string): number | null | undefined {
  if (!text) return undefined;
  const digits = text.replace(/[\s$]/g, '');
  if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(digits)) return null;
  const price = Number(digits.replaceAll('.', ''));
  return price <= MAX_PRICE ? price : null;
}

/** Hay barrios con el mismo nombre en varias comunas: a esos se les añade cuál es. */
export function distinctNames(items: Neighborhood[]): Neighborhood[] {
  const seen = new Map<string, number>();
  for (const { name } of items) seen.set(name, (seen.get(name) ?? 0) + 1);
  return items.map((item) =>
    item.zone && seen.get(item.name)! > 1 ? { ...item, name: `${item.name} (${item.zone})` } : item,
  );
}

const MAX_SUGGESTIONS = 6;

/**
 * Categorías para seguir explorando cuando no hay resultados (RF-BUS-08). Solo las que tienen
 * publicaciones: primero la elegida en el filtro y su familia, después las principales.
 */
export function suggestCategories(
  categories: Category[],
  withListings: string[],
  chosenSlug?: string,
): Category[] {
  const chosen = categories.find(({ slug }) => slug === chosenSlug);
  const familyId = chosen && (chosen.parentId ?? chosen.id);
  const rank = (category: Category) => {
    if (chosen && category.id === chosen.id) return 0;
    if (familyId && (category.id === familyId || category.parentId === familyId)) return 1;
    return category.parentId === null ? 2 : 3;
  };
  return categories
    .filter((category) => withListings.includes(category.slug) && rank(category) < 3)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, MAX_SUGGESTIONS);
}

const money = (value: number) => `$ ${value.toLocaleString('es-CO')}`;

/**
 * Lo escrito en la dirección, convertido en una búsqueda. Lo que no existe en los catálogos se
 * ignora: un enlace viejo sigue sirviendo. Un precio que no se entiende sí se avisa.
 */
export function readSearch(params: SearchParams, { city, categories, neighborhoods }: Catalogs) {
  const q = first(params.q).slice(0, MAX_SEARCH_LENGTH).trim();
  const active: ActiveFilter[] = [];
  const option = (name: string, options: [string, string][]) => {
    const found = options.find(([value]) => value === first(params[name]));
    if (found) active.push({ name, value: found[0], label: found[1] });
    return found?.[0];
  };
  const bySlug = (items: { slug: string; name: string }[]) =>
    items.map(({ slug, name }): [string, string] => [slug, name]);

  const category = option('categoria', bySlug(categories));
  const type = option('tipo', TYPE_OPTIONS);
  const availability = option('disponibilidad', AVAILABILITY_OPTIONS);
  const neighborhood = option('barrio', bySlug(neighborhoods));

  const minPrice = readPrice(first(params.minimo));
  const maxPrice = readPrice(first(params.maximo));
  if (minPrice != null) {
    active.push({ name: 'minimo', value: `${minPrice}`, label: `Desde ${money(minPrice)}` });
  }
  if (maxPrice != null) {
    active.push({ name: 'maximo', value: `${maxPrice}`, label: `Hasta ${money(maxPrice)}` });
  }
  const priceError =
    minPrice === null || maxPrice === null
      ? 'Escribe los precios solo con números, sin centavos. Por ejemplo, 20.000.'
      : minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice
        ? 'El precio mínimo es mayor que el máximo.'
        : null;

  const cursor = first(params.desde);
  const input: Partial<Record<keyof SearchListingsInput, string>> = {
    q,
    city: city.slug,
    ...(category && { category }),
    ...(type && { type }),
    ...(availability && { availability }),
    ...(neighborhood && { neighborhood }),
    ...(minPrice != null && { minPrice: `${minPrice}` }),
    ...(maxPrice != null && { maxPrice: `${maxPrice}` }),
    ...(CURSOR.test(cursor) && { cursor }),
  };
  return { q, active, priceError, input };
}

/** Dirección de la misma búsqueda desde el principio, con los filtros indicados. */
export function searchPath(q: string, city: string | null, filters: ActiveFilter[]): string {
  return `/buscar?${new URLSearchParams([
    ['q', q],
    ...(city ? [['ciudad', city]] : []),
    ...filters.map(({ name, value }) => [name, value]),
  ])}`;
}
