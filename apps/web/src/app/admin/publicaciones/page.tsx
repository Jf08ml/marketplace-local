import type { Metadata } from 'next';
import type { ListingReviewList } from '@marketplace/contracts';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { AdminShell } from '@/features/admin/admin-shell';
import { loadAdmin } from '@/features/admin/load-admin';
import { TYPE_LABELS } from '@/features/listings/labels';

export const metadata: Metadata = { title: 'Publicaciones' };

export default async function ListingReviewsPage() {
  const data = await loadAdmin<ListingReviewList>('listings');
  if (!data) return <ServiceUnavailable />;
  return (
    <AdminShell section="publicaciones" title="Publicaciones por revisar">
      <p className="text-sm text-muted">
        De negocios activos, retenidas porque su texto parece tener un enlace. Las demás se publican
        al verificar el negocio.
      </p>
      {data.items.length === 0 && <p>No hay publicaciones por revisar.</p>}
      <Listings items={data.items} />
      {data.suspended.length > 0 && (
        <section className="grid gap-3">
          <h2 className="text-lg font-bold">Suspendidas</h2>
          <Listings items={data.suspended} />
        </section>
      )}
    </AdminShell>
  );
}

function Listings({ items }: Pick<ListingReviewList, 'items'>) {
  return (
    <ul className="grid gap-3">
      {items.map(({ id, title, type, business }) => (
        <li key={id}>
          <Card>
            <Link
              href={`/admin/publicaciones/${id}`}
              className="font-semibold break-words text-brand-700 underline"
            >
              {title}
            </Link>
            <p className="text-sm break-words text-muted">
              {TYPE_LABELS[type]} · {business.name}
            </p>
          </Card>
        </li>
      ))}
    </ul>
  );
}
