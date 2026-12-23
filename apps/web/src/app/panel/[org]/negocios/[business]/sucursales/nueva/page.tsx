import type { Metadata } from 'next';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { BranchForm } from '@/features/businesses/branch-form';
import { loadBusiness, loadPlaces } from '@/features/businesses/load-business';
import { NoManageAccess } from '@/features/businesses/no-manage-access';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'Agregar sucursal' };

export default async function NewBranchPage({
  params,
}: PageProps<'/panel/[org]/negocios/[business]/sucursales/nueva'>) {
  const { org, business: businessId } = await params;
  const panel = await loadPanel(org);
  if (!panel) return <ServiceUnavailable />;
  const { organization } = panel;
  if (!organization.permissions.includes('business.manage'))
    return <NoManageAccess panel={panel} />;
  const [business, places] = await Promise.all([loadBusiness(panel, businessId), loadPlaces()]);
  if (!business || !places) return <ServiceUnavailable />;
  return (
    <PanelShell panel={panel} section="negocios" title={`Agregar sucursal a ${business.name}`}>
      <BranchForm
        orgId={organization.id}
        businessId={business.id}
        isFirst={business.branches.length === 0}
        // Quien trabaja por su cuenta puede vivir allí: oculta hasta que decida (RS-06).
        defaultVisibility={organization.type === 'INDIVIDUAL' ? 'HIDDEN' : 'PUBLIC'}
        places={places}
      />
    </PanelShell>
  );
}
