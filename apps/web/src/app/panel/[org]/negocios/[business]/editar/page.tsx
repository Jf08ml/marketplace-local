import type { Metadata } from 'next';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { BusinessForm } from '@/features/businesses/business-form';
import { loadBusiness, loadCategories } from '@/features/businesses/load-business';
import { NoManageAccess } from '@/features/businesses/no-manage-access';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'Editar negocio' };

export default async function EditBusinessPage({
  params,
}: PageProps<'/panel/[org]/negocios/[business]/editar'>) {
  const { org, business: businessId } = await params;
  const panel = await loadPanel(org);
  if (!panel) return <ServiceUnavailable />;
  if (!panel.organization.permissions.includes('business.manage')) {
    return <NoManageAccess panel={panel} />;
  }
  const [business, categories] = await Promise.all([
    loadBusiness(panel, businessId),
    loadCategories(),
  ]);
  if (!business || !categories) return <ServiceUnavailable />;
  return (
    <PanelShell panel={panel} section="negocios" title={`Editar ${business.name}`}>
      <BusinessForm orgId={panel.organization.id} business={business} categories={categories} />
    </PanelShell>
  );
}
