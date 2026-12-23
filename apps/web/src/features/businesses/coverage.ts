import type { Coverage, Neighborhood } from '@marketplace/contracts';

/** Lo que se escribe en pantalla: se conserva al cambiar de opción, hasta guardar. */
export interface CoverageDraft {
  type: Coverage['type'];
  cityId: string;
  neighborhoodIds: string[];
  center: Extract<Coverage, { type: 'RADIUS' }>['center'] | null;
  kilometers: string;
}

export function toCoverageDraft(coverage: Coverage | null, cityId: string): CoverageDraft {
  return {
    type: coverage?.type ?? 'CITY',
    cityId: coverage?.cityId ?? cityId,
    neighborhoodIds: coverage?.type === 'NEIGHBORHOOD' ? coverage.neighborhoodIds : [],
    center: coverage?.type === 'RADIUS' ? coverage.center : null,
    kilometers: coverage?.type === 'RADIUS' ? formatKilometers(coverage.radiusM) : '5',
  };
}

/** Solo lo que usa la opción elegida: al dejar el radio se borra su punto. */
export function toCoverage({ type, cityId, ...draft }: CoverageDraft) {
  switch (type) {
    case 'CITY':
      return { type, cityId };
    case 'NEIGHBORHOOD':
      return { type, cityId, neighborhoodIds: draft.neighborhoodIds };
    case 'RADIUS':
      return { type, cityId, center: draft.center, radiusM: parseKilometers(draft.kilometers) };
  }
}

/** «2,5» o «2.5» son 2500 metros. Nulo si no es un número. */
export function parseKilometers(text: string): number | null {
  const value = text.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(value) ? Math.round(Number(value) * 1000) : null;
}

export const formatKilometers = (meters: number) => String(meters / 1000).replace('.', ',');

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Barrios agrupados por comuna, solo los que contienen el texto, sin importar tildes. */
export function groupByZone(neighborhoods: Neighborhood[], search: string) {
  const zones = new Map<string, Neighborhood[]>();
  for (const item of neighborhoods) {
    if (!plain(item.name).includes(plain(search.trim()))) continue;
    const zone = item.zone ?? 'Otros';
    zones.set(zone, [...(zones.get(zone) ?? []), item]);
  }
  return [...zones]
    .map(([zone, items]) => ({ zone, items }))
    .sort((a, b) => a.zone.localeCompare(b.zone, 'es', { numeric: true }));
}
