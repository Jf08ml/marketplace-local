import type { Metadata } from 'next';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import {
  loadBusiness,
  loadCategories,
  loadServiceTypes,
} from '@/features/businesses/load-business';
import { NoManageAccess } from '@/features/businesses/no-manage-access';
import { ServiceProfileForm } from '@/features/businesses/service-profile-form';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'Servicios' };

export default async function ServicesPage({
  params,
}: PageProps<'/panel/[org]/negocios/[business]/servicios'>) {
  const { org, business: businessId } = await params;
  const panel = await loadPanel(org);
  if (!panel) return <ServiceUnavailable />;
  if (!panel.organization.permissions.includes('business.manage')) {
    return <NoManageAccess panel={panel} />;
  }
  const [business, categories, serviceTypes] = await Promise.all([
    loadBusiness(panel, businessId),
    loadCategories(),
    loadServiceTypes(),
  ]);
  if (!business || !categories || !serviceTypes) return <ServiceUnavailable />;
  return (
    <PanelShell panel={panel} section="negocios" title={`Servicios de ${business.name}`}>
      <ServiceProfileForm
        orgId={panel.organization.id}
        businessId={business.id}
        profile={business.serviceProfile}
        serviceTypes={serviceTypes}
        categories={categories}
      />
    </PanelShell>
  );
}
