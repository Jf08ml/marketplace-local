import type { Metadata } from 'next';
import { MapTestLoader } from '@/features/sketches/map-test/map-test-loader';
import { assertSketchesVisible } from '@/features/sketches/visibility';

export const metadata: Metadata = { title: 'Prueba de Mapbox en Neiva' };

/** S1-07: valida el mapa con lugares reales. Se oculta con los bocetos (HIDE_SKETCHES). */
export default function MapTestPage() {
  assertSketchesVisible();
  return <MapTestLoader />;
}
