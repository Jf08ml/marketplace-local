import type { Metadata } from 'next';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { ArchiveBusiness } from '@/features/businesses/archive-business';
import { BusinessDetails } from '@/features/businesses/business-details';
import { STATUS_LABELS } from '@/features/businesses/labels';
import {
  loadBusiness,
  loadCategories,
  loadPlaces,
  loadServiceTypes,
} from '@/features/businesses/load-business';
import { VerificationStatus } from '@/features/businesses/verification-status';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'Negocio' };

const ARCHIVABLE = ['DRAFT', 'REJECTED', 'ACTIVE'];

export default async function BusinessPage({
  params,
}: PageProps<'/panel/[org]/negocios/[business]'>) {
  const { org, business: businessId } = await params;
  const panel = await loadPanel(org);
  if (!panel) return <ServiceUnavailable />;
  const [business, categories, places, serviceTypes] = await Promise.all([
    loadBusiness(panel, businessId),
    loadCategories(),
    loadPlaces(),
    loadServiceTypes(),
  ]);
  if (!business || !categories || !places || !serviceTypes) return <ServiceUnavailable />;

  const { organization } = panel;
  const canManage =
    organization.permissions.includes('business.manage') && business.status !== 'ARCHIVED';

  return (
    <PanelShell panel={panel} section="negocios" title={business.name}>
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={business.status === 'ACTIVE' ? 'brand' : 'neutral'}>
          {STATUS_LABELS[business.status]}
        </Badge>
        {business.status === 'ACTIVE' && (
          <Link
            href={`/negocio/${business.slug}`}
            className="py-1 text-sm text-brand-700 underline"
          >
            Ver página pública
          </Link>
        )}
        {business.status === 'DRAFT' && (
          <p className="text-sm text-muted">Todavía no lo ve nadie fuera de tu organización.</p>
        )}
      </div>

      {business.status === 'SUSPENDED' && (
        <Alert tone="warning" title="La plataforma suspendió este negocio">
          <p>Ni el negocio ni sus publicaciones se ven en el marketplace. Motivo:</p>
          <p className="mt-1 break-words whitespace-pre-line">{business.statusReason}</p>
        </Alert>
      )}
      <VerificationStatus organization={organization} business={business} />

      <BusinessDetails
        orgId={organization.id}
        business={business}
        canManage={canManage}
        categories={categories}
        places={places}
        serviceTypes={serviceTypes}
      />

      {organization.permissions.includes('org.manage') && ARCHIVABLE.includes(business.status) && (
        <ArchiveBusiness orgId={organization.id} businessId={business.id} />
      )}
    </PanelShell>
  );
}
