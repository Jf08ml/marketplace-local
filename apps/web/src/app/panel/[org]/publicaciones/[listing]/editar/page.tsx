import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { loadCategories, loadServiceTypes } from '@/features/businesses/load-business';
import { ListingForm } from '@/features/listings/listing-form';
import { loadListing } from '@/features/listings/load-listing';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'Editar publicación' };

export default async function EditListingPage({
  params,
}: PageProps<'/panel/[org]/publicaciones/[listing]/editar'>) {
  const { org, listing: listingId } = await params;
  const panel = await loadPanel(org);
  if (!panel) return <ServiceUnavailable />;
  const [listing, categories, serviceTypes] = await Promise.all([
    loadListing(panel, listingId),
    loadCategories(),
    loadServiceTypes(),
  ]);
  if (!listing || !categories || !serviceTypes) return <ServiceUnavailable />;
  const orgId = panel.organization.id;
  if (listing.status === 'ARCHIVED') redirect(`/panel/${orgId}/publicaciones/${listing.id}`);
  return (
    <PanelShell panel={panel} section="publicaciones" title="Editar publicación">
      <ListingForm
        orgId={orgId}
        businesses={[]}
        categories={categories}
        serviceTypes={serviceTypes}
        listing={listing}
      />
    </PanelShell>
  );
}
