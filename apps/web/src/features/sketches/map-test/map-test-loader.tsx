'use client';

import dynamic from 'next/dynamic';

// La prueba guarda su estado en localStorage: se renderiza solo en el navegador.
export const MapTestLoader = dynamic(() => import('./map-test'), {
  ssr: false,
  loading: () => (
    <p role="status" className="mx-auto max-w-5xl px-4 py-8 text-muted">
      Cargando la prueba de Mapbox…
    </p>
  ),
});
