import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { loadCategories, loadServiceTypes } from '@/features/businesses/load-business';
import { ListingForm } from '@/features/listings/listing-form';
import { loadBusinesses } from '@/features/listings/load-listing';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'Crear publicación' };

export default async function NewListingPage({
  params,
}: PageProps<'/panel/[org]/publicaciones/nueva'>) {
  const panel = await loadPanel((await params).org);
  if (!panel) return <ServiceUnavailable />;
  const [businesses, categories, serviceTypes] = await Promise.all([
    loadBusinesses(panel),
    loadCategories(),
    loadServiceTypes(),
  ]);
  if (!businesses || !categories || !serviceTypes) return <ServiceUnavailable />;
  const orgId = panel.organization.id;
  // La lista explica que primero hace falta un negocio.
  if (!businesses.length) redirect(`/panel/${orgId}/publicaciones`);
  return (
    <PanelShell panel={panel} section="publicaciones" title="Crear publicación">
      <p className="text-muted">
        Se guarda como borrador. En el paso siguiente agregas las fotos y la publicas.
      </p>
      <ListingForm
        orgId={orgId}
        businesses={businesses}
        categories={categories}
        serviceTypes={serviceTypes}
      />
    </PanelShell>
  );
}
