'use client';

import dynamic from 'next/dynamic';
import { MAP_TOKEN, MapMessage, MapUnavailable } from './map-message';
import type { PointsMapProps } from './types';

const MapboxPointsMap = dynamic(() => import('./mapbox/mapbox-points-map'), {
  ssr: false,
  loading: () => <MapMessage>Cargando el mapa…</MapMessage>,
});

/** Mapa con puntos para elegir. Quien lo usa muestra lo mismo en una lista. */
export function PointsMap(props: PointsMapProps) {
  if (!MAP_TOKEN) return <MapUnavailable />;
  return <MapboxPointsMap {...props} accessToken={MAP_TOKEN} />;
}
