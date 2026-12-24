import type mapboxgl from 'mapbox-gl';
import type { Coordinates } from '../types';

// Estilo clásico de calles: etiquetas de calles y barrios, y más liviano que el estándar 3D en
// celulares modestos.
export const STYLE = 'mapbox://styles/mapbox/streets-v12';

export const toLngLat = ({ latitude, longitude }: Coordinates): [number, number] => [
  longitude,
  latitude,
];

export function describeError(event: mapboxgl.ErrorEvent): string {
  const status = (event.error as { status?: number } | undefined)?.status;
  if (status === 401 || status === 403) {
    console.error('Mapbox rechazó el token: revisa que permita esta dirección.');
    return 'El mapa no está disponible por ahora. Inténtalo de nuevo más tarde.';
  }
  return 'No se pudo cargar parte del mapa. Revisa la conexión.';
}
