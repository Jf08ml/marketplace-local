import type { Neighborhood, SearchNearbyInput } from '@marketplace/contracts';
import type { ActiveFilter, SearchParams } from './search-filters';

/** `?cerca=aqui`: la ubicación de la persona. Cualquier otro valor es un barrio. */
export const HERE = 'aqui';
/**
 * La ubicación va en una cookie corta y no en la dirección, que queda en el historial, en los
 * registros y en los enlaces que se comparten. Solo la recibe la página de búsqueda.
 */
export const POSITION_COOKIE = 'ubicacion';
export const POSITION_MINUTES = 30;
export const RADII_KM = [2, 5, 10, 20] as const;
const DEFAULT_RADIUS_KM = 5;
/** Más lejos no está en la ciudad: «cerca de ti» no diría nada útil. */
const MAX_CITY_KM = 40;

interface Point {
  latitude: number;
  longitude: number;
}
export type Near = SearchNearbyInput['near'];

/** Tres decimales son unos 100 m: basta para ordenar y no señala una casa. */
export const writePosition = ({ latitude, longitude }: Point) =>
  `${latitude.toFixed(3)}_${longitude.toFixed(3)}`;

export function readPosition(text: string | undefined): Point | null {
  const match = /^(-?\d{1,2}\.\d{3})_(-?\d{1,3}\.\d{3})$/.exec(text ?? '');
  if (!match) return null;
  const [latitude, longitude] = [Number(match[1]), Number(match[2])];
  // Los mismos límites que comprueba la API.
  if (latitude < -5 || latitude > 14 || longitude < -82 || longitude > -66) return null;
  return { latitude, longitude };
}

export function isInCity(point: Point, center: Point): boolean {
  const radians = Math.PI / 180;
  const x = (point.longitude - center.longitude) * radians * Math.cos(center.latitude * radians);
  const y = (point.latitude - center.latitude) * radians;
  return Math.hypot(x, y) * 6371 <= MAX_CITY_KM;
}

export interface NearSearch {
  near: Near;
  radiusKm: (typeof RADII_KM)[number];
  order: SearchNearbyInput['order'];
  filter: ActiveFilter;
  /** Para conservar la cercanía en la dirección. Lo predeterminado no se escribe. */
  params: ActiveFilter[];
}

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const param = (name: string, value: string): ActiveFilter => ({ name, value, label: '' });

/** `'MISSING'`: pidió su ubicación, pero la cookie ya venció o el enlace es de otra persona. */
export function readNear(
  params: SearchParams,
  neighborhoods: Neighborhood[],
  position: Point | null,
): NearSearch | 'MISSING' | null {
  const value = one(params.cerca);
  if (!value) return null;
  const neighborhood = neighborhoods.find(({ slug }) => slug === value);
  if (value !== HERE && !neighborhood) return null;
  if (value === HERE && !position) return 'MISSING';
  const radiusKm = RADII_KM.find((km) => `${km}` === one(params.radio)) ?? DEFAULT_RADIUS_KM;
  const order = one(params.orden) === 'distancia' ? 'DISTANCE' : 'RELEVANCE';
  const filter = {
    name: 'cerca',
    value,
    label: neighborhood ? `Cerca de ${neighborhood.name}` : 'Cerca de tu ubicación',
  };
  return {
    near: neighborhood ? { neighborhood: neighborhood.slug } : position!,
    radiusKm,
    order,
    filter,
    params: [
      filter,
      ...(radiusKm === DEFAULT_RADIUS_KM ? [] : [param('radio', `${radiusKm}`)]),
      ...(order === 'DISTANCE' ? [param('orden', 'distancia')] : []),
    ],
  };
}

export const nextRadius = (radiusKm: number) => RADII_KM.find((km) => km > radiusKm);

/** «a 300 m», «a 1,2 km». Hasta el centro de un barrio, solo kilómetros enteros: no es el lugar. */
export function describeDistance(meters: number, approximate: boolean): string {
  if (approximate)
    return meters < 1000 ? 'a menos de 1 km' : `a unos ${Math.round(meters / 1000)} km`;
  return meters < 1000
    ? `a ${meters} m`
    : `a ${(meters / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} km`;
}
