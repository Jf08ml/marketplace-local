import type { Metadata } from 'next';
import type { Synonym } from '@marketplace/contracts';
import { Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { AdminShell } from '@/features/admin/admin-shell';
import { loadAdmin } from '@/features/admin/load-admin';
import { AddSynonym, RemoveSynonym } from '@/features/admin/synonym-forms';

export const metadata: Metadata = { title: 'Sinónimos' };

export default async function SynonymsPage() {
  const data = await loadAdmin<{ items: Synonym[] }>('synonyms');
  if (!data) return <ServiceUnavailable />;
  return (
    <AdminShell section="sinonimos" title="Sinónimos de búsqueda">
      <p className="text-muted">
        Palabras distintas para lo mismo. Los cambios valen desde la siguiente búsqueda. Las tildes,
        las mayúsculas y los errores comunes ya se toleran.
      </p>
      <AddSynonym />
      {data.items.length === 0 && <p className="text-muted">No hay sinónimos.</p>}
      <ul className="grid gap-3">
        {data.items.map((synonym) => (
          <li key={synonym.id}>
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold break-words">
                  {synonym.term} {synonym.twoWay ? '=' : '→'} {synonym.expansion}
                </p>
                <p className="text-sm text-muted">
                  {synonym.twoWay
                    ? 'En ambos sentidos'
                    : `Buscar «${synonym.expansion}» no encuentra «${synonym.term}»`}
                </p>
              </div>
              <RemoveSynonym synonym={synonym} />
            </Card>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
