import type { Metadata } from 'next';
import type { ModerationHistory, Report } from '@marketplace/contracts';
import Link from 'next/link';
import { Badge, Card } from '@/components/ui/card';
import { Fact } from '@/components/ui/fact';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { AdminShell } from '@/features/admin/admin-shell';
import { formatInstant, REPORT_STATUS_LABELS } from '@/features/admin/labels';
import { loadAdmin } from '@/features/admin/load-admin';
import { ModerationLog } from '@/features/admin/moderation-log';
import { ReportReview } from '@/features/admin/report-review';
import { STATUS_LABELS as BUSINESS_STATUS } from '@/features/businesses/labels';
import { STATUS_LABELS as LISTING_STATUS } from '@/features/listings/labels';
import { REPORT_REASON_LABELS } from '@/features/marketplace/report-reasons';

export const metadata: Metadata = { title: 'Reporte' };

const link = 'break-words text-brand-700 underline';

export default async function ReportPage({ params }: PageProps<'/admin/reportes/[id]'>) {
  const { id } = await params;
  const report = await loadAdmin<Report>(`reports/${encodeURIComponent(id)}`);
  if (!report) return <ServiceUnavailable />;
  const { status, reason, details, createdAt, listing, business, organization, others } = report;
  const history = await loadAdmin<ModerationHistory>(`organizations/${organization.id}/moderation`);
  if (!history) return <ServiceUnavailable />;
  const visible = business.status === 'ACTIVE' && (!listing || listing.status === 'PUBLISHED');
  return (
    <AdminShell section="reportes" title={listing?.title ?? business.name}>
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={status === 'OPEN' ? 'brand' : 'neutral'}>{REPORT_STATUS_LABELS[status]}</Badge>
        {visible && (
          <Link
            href={listing ? `/p/${listing.slug}` : `/negocio/${business.slug}`}
            className="py-1 text-sm text-brand-700 underline"
          >
            Ver página pública
          </Link>
        )}
      </div>
      <Card>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label="Motivo">{REPORT_REASON_LABELS[reason]}</Fact>
          <Fact label="Recibido">{formatInstant(createdAt)}</Fact>
          {listing && (
            <Fact label="Publicación">
              <Link href={`/admin/publicaciones/${listing.id}`} className={link}>
                {listing.title}
              </Link>{' '}
              ({LISTING_STATUS[listing.status].toLowerCase()})
            </Fact>
          )}
          <Fact label="Negocio">
            {business.name} ({BUSINESS_STATUS[business.status].toLowerCase()})
          </Fact>
          <Fact label="Organización">
            <Link href={`/admin/organizaciones/${organization.id}`} className={link}>
              {organization.name}
            </Link>
          </Fact>
        </dl>
        {details && (
          <div className="mt-4 grid gap-1">
            <p className="text-sm font-semibold">Lo que cuenta quien reportó</p>
            <p className="break-words whitespace-pre-line">{details}</p>
          </div>
        )}
      </Card>
      <ReportReview report={report} />
      {others.length > 0 && (
        <Card className="grid gap-3">
          <h2 className="font-semibold">Otros reportes de lo mismo</h2>
          <ul className="grid gap-3">
            {others.map((other) => (
              <li key={other.id} className="grid gap-0.5 text-sm">
                <p>
                  <strong>{REPORT_REASON_LABELS[other.reason]}</strong> ·{' '}
                  {REPORT_STATUS_LABELS[other.status]} · {formatInstant(other.createdAt)}
                </p>
                {other.details && (
                  <p className="break-words whitespace-pre-line">{other.details}</p>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <ModerationLog items={history.items} />
    </AdminShell>
  );
}
