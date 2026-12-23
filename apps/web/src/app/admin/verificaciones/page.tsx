import type { Metadata } from 'next';
import type { VerificationSummary } from '@marketplace/contracts';
import Link from 'next/link';
import { Badge, Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { AdminShell } from '@/features/admin/admin-shell';
import { VERIFICATION_LABELS } from '@/features/admin/labels';
import { loadAdmin } from '@/features/admin/load-admin';

export const metadata: Metadata = { title: 'Verificaciones' };

const date = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: 'America/Bogota' });

export default async function VerificationsPage() {
  const data = await loadAdmin<{ items: VerificationSummary[] }>('verifications');
  if (!data) return <ServiceUnavailable />;
  return (
    <AdminShell section="verificaciones" title="Verificaciones">
      {data.items.length === 0 && <p className="text-muted">No hay negocios por verificar.</p>}
      <ul className="grid gap-3">
        {data.items.map(({ id, status, submittedAt, business, organization }) => (
          <li key={id}>
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <Link
                  href={`/admin/verificaciones/${id}`}
                  className="font-semibold break-words text-brand-700 underline"
                >
                  {business.name}
                </Link>
                <p className="text-sm break-words text-muted">
                  {organization.name} · Enviado el {date.format(new Date(submittedAt))}
                  {business.status === 'ACTIVE' && ' · Cambió sus datos legales'}
                </p>
              </div>
              <Badge tone={status === 'NEEDS_INFO' ? 'neutral' : 'brand'}>
                {VERIFICATION_LABELS[status]}
              </Badge>
            </Card>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
