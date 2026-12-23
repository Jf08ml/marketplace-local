import type { Metadata } from 'next';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { loadBusiness, loadPlaces } from '@/features/businesses/load-business';
import { NoManageAccess } from '@/features/businesses/no-manage-access';
import { PrivateBaseForm } from '@/features/businesses/private-base-form';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'No atiendo en un local' };

export default async function PrivateBasePage({
  params,
}: PageProps<'/panel/[org]/negocios/[business]/sin-local'>) {
  const { org, business: businessId } = await params;
  const panel = await loadPanel(org);
  if (!panel) return <ServiceUnavailable />;
  if (!panel.organization.permissions.includes('business.manage')) {
    return <NoManageAccess panel={panel} />;
  }
  const [business, places] = await Promise.all([loadBusiness(panel, businessId), loadPlaces()]);
  if (!business || !places) return <ServiceUnavailable />;
  return (
    <PanelShell panel={panel} section="negocios" title="No atiendo en un local">
      <p className="max-w-xl text-muted">
        Para quien trabaja a domicilio. Nunca mostraremos una dirección: tú decides si la gente ve
        tu barrio o nada.
      </p>
      <PrivateBaseForm
        orgId={panel.organization.id}
        businessId={business.id}
        privateBase={business.privateBase}
        places={places}
      />
    </PanelShell>
  );
}
