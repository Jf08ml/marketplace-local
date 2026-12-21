import type { ReactNode } from 'react';
import { assertSketchesVisible } from '@/features/sketches/visibility';

// Sin páginas estáticas: cada petición decide según HIDE_SKETCHES y el contenido de los
// bocetos no queda generado de antemano. El proxy es la barrera principal.
export const dynamic = 'force-dynamic';

/** Bocetos para entrevistas. Se ocultan con HIDE_SKETCHES=true y se borran antes del lanzamiento. */
export default function SketchesLayout({ children }: { children: ReactNode }) {
  assertSketchesVisible();
  return (
    <>
      <div
        className="bg-accent-50 px-4 py-2 text-center text-sm font-semibold text-accent-700"
        role="note"
      >
        Boceto con datos de ejemplo: los negocios, precios y disponibilidad no son reales.
      </div>
      {children}
    </>
  );
}
