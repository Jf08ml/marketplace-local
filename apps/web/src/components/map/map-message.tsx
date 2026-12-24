import type { ReactNode } from 'react';

// Next sustituye este valor al compilar. Cada ambiente usa su propio token restringido por URL:
// uno en `.env.local` para desarrollo y otro en Vercel para staging.
export const MAP_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? '';

export function MapMessage({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="grid min-h-80 place-items-center rounded-card border border-dashed border-line bg-white p-4 text-center text-muted"
    >
      <p>{children}</p>
    </div>
  );
}

export function MapUnavailable() {
  // Quien lo lee es un comerciante o un visitante: el detalle técnico queda en la consola.
  console.error('Falta NEXT_PUBLIC_MAPBOX_TOKEN: defínelo y vuelve a compilar.');
  return (
    <MapMessage>El mapa no está disponible por ahora. Inténtalo de nuevo más tarde.</MapMessage>
  );
}
