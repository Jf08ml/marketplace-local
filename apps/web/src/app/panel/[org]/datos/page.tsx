import type { Metadata } from 'next';
import type { LegalInfo } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { DOCUMENT_LABELS } from '@/features/panel/labels';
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
  const legal = dataOrNull(await serverGet<LegalInfo>(`v1/orgs/${organization.id}/legal-info`));
  if (!legal) return <ServiceUnavailable />;
  const { notificationCity: city } = legal;
  const rows = [
    ['Nombre o razón social', legal.legalName],
    [DOCUMENT_LABELS[legal.documentType], legal.documentNumber],
    ['Dirección de notificaciones', legal.notificationAddress],
    ['Ciudad', `${city.name}, ${city.department}`],
    ['Teléfono', legal.phone],
  ];
  return (
    <PanelShell panel={panel} section="datos" title="Datos legales">
      <Card>
        <dl className="grid gap-4 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="font-semibold break-words">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <p className="text-sm text-muted">Por ahora no se pueden modificar desde el panel.</p>
    </PanelShell>
  );
}
