import type { Metadata } from 'next';
import type { LegalInfo } from '@marketplace/contracts';
import { notFound } from 'next/navigation';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { LegalInfoForm } from '@/features/panel/legal-info-form';
import { loadCityOptions } from '@/features/panel/load-cities';
import { dataOrNull, loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';
import { serverGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Editar datos legales' };

export default async function EditLegalInfoPage({
  params,
}: PageProps<'/panel/[org]/datos/editar'>) {
  const panel = await loadPanel((await params).org);
  if (!panel) return <ServiceUnavailable />;
  const { organization } = panel;
  if (!organization.permissions.includes('org.manage')) notFound();
  const accepted = organization.ownerAccepted;
  const [cities, legal] = await Promise.all([
    loadCityOptions(),
    accepted
      ? serverGet<LegalInfo>(`v1/orgs/${organization.id}/legal-info`).then(dataOrNull)
      : undefined,
  ]);
  if (!cities || legal === null) return <ServiceUnavailable />;
  const place = legal
    ? { department: legal.notificationCity.department, cityId: legal.notificationCity.id }
    : cities.place;
  return (
    <PanelShell
      panel={panel}
      section="datos"
      title={accepted ? 'Editar datos legales' : 'Confirmar datos legales'}
    >
      <p className="text-sm text-muted">
        {accepted
          ? 'Si cambias el nombre o el documento, volveremos a verificar tus negocios. Seguirán visibles mientras tanto.'
          : 'Identifican a quien vende, como pide el Estatuto del Consumidor. En el panel solo los ven los propietarios.'}
      </p>
      <LegalInfoForm
        orgId={organization.id}
        organizationName={organization.name}
        company={organization.type === 'COMPANY'}
        initial={legal}
        departments={cities.departments}
        place={place}
      />
    </PanelShell>
  );
}
