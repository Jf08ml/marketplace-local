import type { Metadata } from 'next';
import type { SearchTermList } from '@marketplace/contracts';
import Link from 'next/link';
import { Badge, Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { AdminShell } from '@/features/admin/admin-shell';
import { loadAdmin } from '@/features/admin/load-admin';
import { ReviewTerm } from '@/features/admin/review-term';
import { CLASS_OPTIONS, TERM_CLASSES } from '@/features/admin/search-term-labels';
import { formatDate } from '@/features/listings/price';
import { cx } from '@/lib/cx';

export const metadata: Metadata = { title: 'Búsquedas sin resultados' };

export default async function SearchTermsPage({ searchParams }: PageProps<'/admin/busquedas'>) {
  const reviewed = (await searchParams).ver === 'clasificadas';
  const data = await loadAdmin<SearchTermList>(`search-terms?reviewed=${reviewed}`);
  if (!data) return <ServiceUnavailable />;
  const { items, pendingRepeated } = data;
  return (
    <AdminShell section="busquedas" title="Búsquedas sin resultados">
      <p className="text-muted">
        Lo que se buscó sin filtros en los últimos 90 días y no encontró nada. Cada persona cuenta
        una vez al día. Los correos y teléfonos escritos en el buscador no se guardan.
      </p>
      <nav aria-label="Estado" className="flex flex-wrap gap-2">
        {[
          { label: 'Sin clasificar', href: '/admin/busquedas', current: !reviewed },
          { label: 'Clasificadas', href: '/admin/busquedas?ver=clasificadas', current: reviewed },
        ].map(({ label, href, current }) => (
          <Link
            key={href}
            href={href}
            aria-current={current ? 'page' : undefined}
            className={cx(
              'flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold',
              current
                ? 'border-brand-700 bg-brand-50 text-brand-800'
                : 'border-line bg-white hover:bg-brand-50',
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
      {!reviewed && pendingRepeated > 0 && (
        <p className="font-semibold">
          {pendingRepeated === 1
            ? '1 búsqueda repetida por clasificar.'
            : `${pendingRepeated} búsquedas repetidas por clasificar.`}
        </p>
      )}
      {items.length > 0 && (
        <details className="rounded-card border border-line bg-white">
          <summary className="min-h-11 cursor-pointer px-4 py-2.5 font-semibold">
            Qué significa cada motivo
          </summary>
          <dl className="grid gap-3 border-t border-line p-4 text-sm">
            {CLASS_OPTIONS.map(([id, { label, help }]) => (
              <div key={id}>
                <dt className="font-semibold">{label}</dt>
                <dd className="text-muted">{help}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {items.length === 0 && (
        <p className="text-muted">
          {reviewed ? 'Todavía no has clasificado ninguna.' : 'No hay búsquedas por clasificar.'}
        </p>
      )}
      <ul className="grid gap-3">
        {items.map((item) => (
          <li key={item.term}>
            <Card className="grid gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    href={`/buscar?q=${encodeURIComponent(item.example)}`}
                    prefetch={false}
                    className="font-semibold break-words text-brand-700 underline"
                  >
                    {item.example}
                  </Link>
                  <p className="text-sm text-muted">
                    {item.searches === 1 ? '1 búsqueda' : `${item.searches} búsquedas`} · última el{' '}
                    {formatDate(item.lastSearchedAt)}
                  </p>
                </div>
                {item.classification && <Badge>{TERM_CLASSES[item.classification].label}</Badge>}
              </div>
              {/* La clave refresca el formulario tras guardar. */}
              <ReviewTerm key={`${item.classification}-${item.notes}`} item={item} />
              {item.classification === 'MISSING_SYNONYM' && (
                <p className="text-sm">
                  <Link href="/admin/sinonimos" className="text-brand-700 underline">
                    Agregar el sinónimo
                  </Link>
                </p>
              )}
            </Card>
          </li>
        ))}
      </ul>
      {items.length === 50 && (
        <p className="text-sm text-muted">Se muestran las 50 más buscadas.</p>
      )}
    </AdminShell>
  );
}
