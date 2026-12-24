'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import type { EventOf } from '@marketplace/contracts';
import { previousPath, recordEvent, sourceOf } from './record-event';

/** Última página vista en esta pestaña. Vive en memoria: se pierde al cerrarla o recargarla. */
let lastPath: string | null = null;

/** Va después del contenido, para que cada página lea la anterior antes de que cambie. */
export function TrackPath() {
  const pathname = usePathname();
  useEffect(() => {
    lastPath = pathname;
  }, [pathname]);
  return null;
}

export function RecordView({ business, listing }: { business: string; listing?: string }) {
  useEffect(() => {
    const previous = lastPath ?? previousPath(document.referrer, location.origin);
    recordEvent({ type: 'VIEW', business, listing, source: sourceOf(previous) });
  }, [business, listing]);
  return null;
}

/** Una vez por búsqueda distinta, después de mostrar los resultados. */
export function RecordSearch({
  search,
  results,
}: {
  /** Los parámetros con los que se buscó: la API los comprueba igual que al buscar. */
  search: Record<string, string>;
  results: number;
}) {
  const event = JSON.stringify({ type: 'SEARCH', search, results });
  useEffect(() => recordEvent(JSON.parse(event) as EventOf<'SEARCH'>), [event]);
  return null;
}
