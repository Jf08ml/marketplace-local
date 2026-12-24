'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { ImportJob } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { api } from '@/lib/api';
import { countProducts } from './labels';

const POLL_MS = 2_000;
const SLOW_MS = 60_000;

/** Pregunta por el estado hasta que termine la revisión o la importación y entonces actualiza la página. */
export function ImportProgress({
  orgId,
  importId,
  importing,
}: {
  orgId: string;
  importId: string;
  importing: boolean;
}) {
  const router = useRouter();
  const [slow, setSlow] = useState(false);
  const [imported, setImported] = useState(0);

  useEffect(() => {
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    async function check() {
      const result = await api<ImportJob>(`v1/orgs/${orgId}/imports/${importId}`);
      if (stopped) return;
      if (result.ok) {
        if (!['UPLOADED', 'VALIDATING', 'IMPORTING'].includes(result.data.status)) {
          router.refresh();
          return;
        }
        setImported(result.data.importedRows);
      }
      if (Date.now() - started > SLOW_MS) setSlow(true);
      timer = setTimeout(() => void check(), POLL_MS);
    }
    timer = setTimeout(() => void check(), POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [orgId, importId, router]);

  return (
    <Alert title={importing ? 'Importando…' : 'Revisando el archivo…'}>
      {slow
        ? 'Está tardando más de lo normal. Puedes salir y volver más tarde: queda en «Importaciones recientes».'
        : 'Suele tardar unos segundos.'}
      {imported > 0 && ` Van ${countProducts(imported)}.`}
    </Alert>
  );
}
