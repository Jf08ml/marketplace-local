'use client';

import dynamic from 'next/dynamic';
import type { LocationPickerProps } from './types';

// Next sustituye este valor al compilar. Cada ambiente usa su propio token restringido por URL:
// uno en `.env.local` para desarrollo y otro en Vercel para staging.
const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? '';

// El código del proveedor solo se descarga en las páginas que muestran un mapa.
const MapboxLocationPicker = dynamic(() => import('./mapbox/mapbox-location-picker'), {
  ssr: false,
  loading: () => <MapMessage>Cargando el mapa…</MapMessage>,
});

function MapMessage({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="status"
      className="grid min-h-80 place-items-center rounded-card border border-dashed border-line bg-white p-4 text-center text-muted"
    >
      <p>{children}</p>
    </div>
  );
}

/** Mapa para elegir una ubicación. No expone nada del proveedor. */
export function LocationPicker(props: LocationPickerProps) {
  if (!token) {
    return (
      <MapMessage>
        Falta el token del mapa: define <code>NEXT_PUBLIC_MAPBOX_TOKEN</code> y vuelve a compilar.
      </MapMessage>
    );
  }
  return <MapboxLocationPicker {...props} accessToken={token} className={props.className} />;
}
