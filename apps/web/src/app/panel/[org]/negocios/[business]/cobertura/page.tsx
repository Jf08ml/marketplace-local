import type { Metadata } from 'next';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { CoverageForm } from '@/features/businesses/coverage-form';
import { loadBusiness, loadPlaces } from '@/features/businesses/load-business';
import { NoManageAccess } from '@/features/businesses/no-manage-access';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'Zona de cobertura' };

export default async function CoveragePage({
  params,
}: PageProps<'/panel/[org]/negocios/[business]/cobertura'>) {
  const { org, business: businessId } = await params;
  const panel = await loadPanel(org);
  if (!panel) return <ServiceUnavailable />;
  if (!panel.organization.permissions.includes('business.manage')) {
    return <NoManageAccess panel={panel} />;
  }
  const [business, places] = await Promise.all([loadBusiness(panel, businessId), loadPlaces()]);
  if (!business || !places) return <ServiceUnavailable />;
  return (
    <PanelShell panel={panel} section="negocios" title="Zona de cobertura">
      <p className="max-w-xl text-muted">Dónde atiende {business.name} a domicilio.</p>
      <CoverageForm
        orgId={panel.organization.id}
        businessId={business.id}
        coverage={business.coverage}
        places={places}
      />
    </PanelShell>
  );
}
