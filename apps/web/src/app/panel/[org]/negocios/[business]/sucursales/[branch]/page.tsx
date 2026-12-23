import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { BranchForm } from '@/features/businesses/branch-form';
import { loadBusiness, loadPlaces } from '@/features/businesses/load-business';
import { NoManageAccess } from '@/features/businesses/no-manage-access';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'Editar sucursal' };

export default async function EditBranchPage({
  params,
}: PageProps<'/panel/[org]/negocios/[business]/sucursales/[branch]'>) {
  const { org, business: businessId, branch: branchId } = await params;
  const panel = await loadPanel(org);
  if (!panel) return <ServiceUnavailable />;
  if (!panel.organization.permissions.includes('business.manage')) {
    return <NoManageAccess panel={panel} />;
  }
  const [business, places] = await Promise.all([loadBusiness(panel, businessId), loadPlaces()]);
  if (!business || !places) return <ServiceUnavailable />;
  const branch = business.branches.find((item) => item.id === branchId);
  if (!branch) notFound();
  return (
    <PanelShell panel={panel} section="negocios" title={`Editar ${branch.name}`}>
      <BranchForm
        orgId={panel.organization.id}
        businessId={business.id}
        branch={branch}
        isFirst={false}
        defaultVisibility="HIDDEN"
        places={places}
      />
    </PanelShell>
  );
}
