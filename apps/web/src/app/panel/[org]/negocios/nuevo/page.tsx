import type { Metadata } from 'next';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { BusinessForm } from '@/features/businesses/business-form';
import { loadCategories } from '@/features/businesses/load-business';
import { NoManageAccess } from '@/features/businesses/no-manage-access';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'Crear negocio' };

export default async function NewBusinessPage({
  params,
}: PageProps<'/panel/[org]/negocios/nuevo'>) {
  const panel = await loadPanel((await params).org);
  if (!panel) return <ServiceUnavailable />;
  if (!panel.organization.permissions.includes('business.manage')) {
    return <NoManageAccess panel={panel} />;
  }
  const categories = await loadCategories();
  if (!categories) return <ServiceUnavailable />;
  return (
    <PanelShell panel={panel} section="negocios" title="Crear negocio">
      <BusinessForm orgId={panel.organization.id} categories={categories} />
    </PanelShell>
  );
}
