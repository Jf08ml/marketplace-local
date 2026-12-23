import type { Metadata } from 'next';
import type { LegalInfo } from '@marketplace/contracts';
import { redirect } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { LegalInfoList } from '@/features/panel/legal-info-list';
import { dataOrNull, loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';
import { serverGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Datos legales' };

export default async function LegalInfoPage({ params }: PageProps<'/panel/[org]/datos'>) {
  const panel = await loadPanel((await params).org);
  if (!panel) return <ServiceUnavailable />;
  const { organization } = panel;
  if (!organization.permissions.includes('org.manage')) {
    return (
      <PanelShell panel={panel} section="datos" title="Datos legales">
        <Alert tone="warning">Solo los propietarios pueden ver los datos legales.</Alert>
      </PanelShell>
    );
  }
  // Todavía no hay datos que mostrar: hay que confirmarlos.
  if (!organization.ownerAccepted) redirect(`/panel/${organization.id}/datos/editar`);
  const legal = dataOrNull(await serverGet<LegalInfo>(`v1/orgs/${organization.id}/legal-info`));
  if (!legal) return <ServiceUnavailable />;
  return (
    <PanelShell panel={panel} section="datos" title="Datos legales">
      <Card>
        <LegalInfoList legal={legal} />
      </Card>
      <div>
        <ButtonLink href={`/panel/${organization.id}/datos/editar`} variant="secondary">
          Editar datos legales
        </ButtonLink>
      </div>
    </PanelShell>
  );
}
