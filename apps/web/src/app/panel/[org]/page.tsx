import type { Metadata } from 'next';
import { Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { TYPE_LABELS } from '@/features/panel/labels';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'Panel' };

export default async function PanelHomePage({ params }: PageProps<'/panel/[org]'>) {
  const panel = await loadPanel((await params).org);
  if (!panel) return <ServiceUnavailable />;
  const { organization } = panel;
  return (
    <PanelShell panel={panel} section="inicio" title="Inicio">
      <Card>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-muted">Tipo</dt>
            <dd className="font-semibold">{TYPE_LABELS[organization.type]}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Límite de publicaciones</dt>
            <dd className="font-semibold">{organization.listingLimit}</dd>
          </div>
        </dl>
      </Card>
      <p className="text-sm text-muted">
        Todavía no se pueden crear negocios ni publicaciones: esa parte está en construcción.
      </p>
    </PanelShell>
  );
}
