import type { Metadata } from 'next';
import type { BusinessSummary, Listing } from '@marketplace/contracts';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { loadCategories, loadServiceTypes } from '@/features/businesses/load-business';
import { STATUS_LABELS, statusTone } from '@/features/listings/labels';
import { ListingActions } from '@/features/listings/listing-actions';
import { ListingDetails } from '@/features/listings/listing-details';
import { loadBusinesses, loadListing } from '@/features/listings/load-listing';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'Publicación' };

function statusHint(status: Listing['status'], business: BusinessSummary | undefined): string {
  if (business?.status === 'SUSPENDED' && (status === 'PUBLISHED' || status === 'PENDING_REVIEW')) {
    return 'No se ve en el marketplace mientras el negocio esté suspendido.';
  }
  switch (status) {
    case 'DRAFT':
      return 'Solo la ve tu organización.';
    case 'PENDING_REVIEW':
      return business?.status === 'ACTIVE'
        ? 'La revisaremos antes de mostrarla, porque el texto parece tener un enlace.'
        : 'Se mostrará cuando verifiquemos el negocio. Envíalo a verificación desde «Negocios».';
    case 'PUBLISHED':
      return 'Visible en el marketplace.';
    case 'PAUSED':
      return 'No se ve en el marketplace, pero ocupa un cupo.';
    case 'REJECTED':
      return 'Corrígela para poder publicarla.';
    case 'SUSPENDED':
      return 'La plataforma la retiró del marketplace. Puedes corregirla, pero solo la plataforma la restaura.';
    case 'ARCHIVED':
      return 'Ya no se puede publicar ni editar.';
  }
}

export default async function ListingPage({
  params,
}: PageProps<'/panel/[org]/publicaciones/[listing]'>) {
  const { org, listing: listingId } = await params;
  const panel = await loadPanel(org);
  if (!panel) return <ServiceUnavailable />;
  const [listing, businesses, categories, serviceTypes] = await Promise.all([
    loadListing(panel, listingId),
    loadBusinesses(panel),
    loadCategories(),
    loadServiceTypes(),
  ]);
  if (!listing || !businesses || !categories || !serviceTypes) return <ServiceUnavailable />;

  const { organization } = panel;
  // Los negocios archivados no están en la lista.
  const business = businesses.find((item) => item.id === listing.businessId);
  const open = listing.status !== 'ARCHIVED' && business !== undefined;
  const canEdit = open && organization.permissions.includes('listings.edit');
  const canPublish = open && organization.permissions.includes('listings.publish');

  return (
    <PanelShell panel={panel} section="publicaciones" title={listing.title}>
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={statusTone(listing.status)}>{STATUS_LABELS[listing.status]}</Badge>
        <p className="text-sm text-muted">{statusHint(listing.status, business)}</p>
        {listing.status === 'PUBLISHED' && business?.status === 'ACTIVE' && (
          <Link href={`/p/${listing.slug}`} className="py-1 text-sm text-brand-700 underline">
            Ver página pública
          </Link>
        )}
      </div>
      {listing.statusReason && (
        <Alert
          tone="warning"
          title={
            listing.status === 'SUSPENDED' ? 'Motivo de la suspensión' : 'Motivo de la revisión'
          }
        >
          {listing.statusReason}
        </Alert>
      )}
      {canPublish && <ListingActions orgId={organization.id} listing={listing} />}
      {canEdit && !canPublish && listing.status === 'DRAFT' && (
        <p className="text-sm text-muted">
          Cuando esté lista, un propietario o administrador puede publicarla.
        </p>
      )}

      {canEdit && (listing.images.length === 0 || !listing.description) && (
        <p className="text-sm text-muted">
          Te recomendamos agregar{' '}
          {[listing.images.length === 0 && 'una foto', !listing.description && 'una descripción']
            .filter(Boolean)
            .join(' y ')}
          . No es obligatorio.
        </p>
      )}

      <ListingDetails
        orgId={organization.id}
        listing={listing}
        businessName={business?.name ?? 'Negocio archivado'}
        canEdit={canEdit}
        categories={categories}
        serviceTypes={serviceTypes}
      />
    </PanelShell>
  );
}
