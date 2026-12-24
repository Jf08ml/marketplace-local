import type { Metadata } from 'next';
import type { ReportList } from '@marketplace/contracts';
import Link from 'next/link';
import { Badge, Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { AdminShell } from '@/features/admin/admin-shell';
import { formatInstant, REPORT_STATUS_LABELS } from '@/features/admin/labels';
import { loadAdmin } from '@/features/admin/load-admin';
import { REPORT_REASON_LABELS } from '@/features/marketplace/report-reasons';

export const metadata: Metadata = { title: 'Reportes' };

export default async function ReportsPage() {
  const data = await loadAdmin<ReportList>('reports');
  if (!data) return <ServiceUnavailable />;
  return (
    <AdminShell section="reportes" title="Reportes">
      {data.items.length === 0 && <p className="text-muted">No hay reportes por revisar.</p>}
      <ul className="grid gap-3">
        {data.items.map(({ id, status, reason, createdAt, listing, business }) => (
          <li key={id}>
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <Link
                  href={`/admin/reportes/${id}`}
                  className="font-semibold break-words text-brand-700 underline"
                >
                  {listing?.title ?? business.name}
                </Link>
                <p className="text-sm break-words text-muted">
                  {listing ? `Publicación de ${business.name}` : 'Negocio'} ·{' '}
                  {REPORT_REASON_LABELS[reason]} · {formatInstant(createdAt)}
                </p>
              </div>
              <Badge tone={status === 'OPEN' ? 'brand' : 'neutral'}>
                {REPORT_STATUS_LABELS[status]}
              </Badge>
            </Card>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
