import type { Metadata } from 'next';
import Link from 'next/link';
import type { BusinessSummary } from '@marketplace/contracts';
import { ButtonLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { STATUS_LABELS } from '@/features/businesses/labels';
import { dataOrNull, loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';
import { serverGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Negocios' };

export default async function BusinessesPage({ params }: PageProps<'/panel/[org]/negocios'>) {
  const panel = await loadPanel((await params).org);
  if (!panel) return <ServiceUnavailable />;
  const { organization } = panel;
  const list = dataOrNull(
    await serverGet<{ items: BusinessSummary[] }>(`v1/orgs/${organization.id}/businesses`),
  );
  if (!list) return <ServiceUnavailable />;
  const base = `/panel/${organization.id}/negocios`;
  const canManage = organization.permissions.includes('business.manage');
  return (
    <PanelShell panel={panel} section="negocios" title="Negocios">
      {list.items.length === 0 && (
        <p className="text-muted">
          {canManage
            ? 'Aún no hay negocios. Crea el primero con el nombre que conocen tus clientes.'
            : 'Aún no hay negocios en esta organización.'}
        </p>
      )}
      <ul className="grid gap-3">
        {list.items.map((item) => (
          <li key={item.id}>
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href={`${base}/${item.id}`}
                className="min-w-0 font-semibold break-words text-brand-700 underline"
              >
                {item.name}
              </Link>
              <Badge tone={item.status === 'ACTIVE' ? 'brand' : 'neutral'}>
                {STATUS_LABELS[item.status]}
              </Badge>
            </Card>
          </li>
        ))}
      </ul>
      {canManage && (
        <div>
          <ButtonLink href={`${base}/nuevo`}>Crear negocio</ButtonLink>
        </div>
      )}
    </PanelShell>
  );
}
