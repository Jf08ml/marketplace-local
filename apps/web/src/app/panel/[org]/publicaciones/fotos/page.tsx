import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { BatchPhotos } from '@/features/listings/batch-photos';
import { loadBusinesses } from '@/features/listings/load-listing';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'Subir fotos en lote' };

export default async function BatchPhotosPage({
  params,
}: PageProps<'/panel/[org]/publicaciones/fotos'>) {
  const panel = await loadPanel((await params).org);
  if (!panel) return <ServiceUnavailable />;
  const businesses = await loadBusinesses(panel);
  if (!businesses) return <ServiceUnavailable />;
  const orgId = panel.organization.id;
  // La lista explica que primero hace falta un negocio.
  if (!businesses.length) redirect(`/panel/${orgId}/publicaciones`);
  return (
    <PanelShell panel={panel} section="publicaciones" title="Subir fotos en lote">
      <Card className="grid gap-2 text-sm">
        <h2 className="text-base font-semibold">1. Nombra los archivos</h2>
        <p>
          Usa el código de la publicación: <strong className="whitespace-nowrap">A100.jpg</strong>.
          Si no tiene código, usa su título completo.
        </p>
        <p>
          Para varias fotos agrega un número:{' '}
          <strong className="whitespace-nowrap">A100-2.jpg</strong>,{' '}
          <strong className="whitespace-nowrap">A100-3.jpg</strong>. La que no lleva número es la
          portada. Caben 8 por publicación.
        </p>
      </Card>
      <BatchPhotos orgId={orgId} businesses={businesses} />
    </PanelShell>
  );
}
