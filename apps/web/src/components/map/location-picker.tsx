'use client';

import dynamic from 'next/dynamic';
import { MAP_TOKEN, MapMessage, MapUnavailable } from './map-message';
import type { LocationPickerProps } from './types';

// El código del proveedor solo se descarga en las páginas que muestran un mapa.
const MapboxLocationPicker = dynamic(() => import('./mapbox/mapbox-location-picker'), {
  ssr: false,
  loading: () => <MapMessage>Cargando el mapa…</MapMessage>,
});

/** Mapa para elegir una ubicación. No expone nada del proveedor. */
export function LocationPicker(props: LocationPickerProps) {
  if (!MAP_TOKEN) return <MapUnavailable />;
  return <MapboxLocationPicker {...props} accessToken={MAP_TOKEN} />;
}
