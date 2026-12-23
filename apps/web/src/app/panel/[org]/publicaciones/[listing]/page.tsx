import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import type { BusinessSummary, Listing } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { loadCategories, loadServiceTypes } from '@/features/businesses/load-business';
import { AvailabilityNotice } from '@/features/catalog/availability-notice';
import {
  AVAILABILITY_LABELS,
  STATUS_LABELS,
  statusTone,
  TYPE_LABELS,
  UNIT_LABELS,
} from '@/features/listings/labels';
import { ConfirmOffer, ListingActions } from '@/features/listings/listing-actions';
import { ListingPhotos } from '@/features/listings/listing-photos';
import { loadBusinesses, loadListing } from '@/features/listings/load-listing';
import { describePrice, formatPesos } from '@/features/listings/price';
import { loadPanel } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

export const metadata: Metadata = { title: 'Publicación' };

const date = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Bogota',
});

function statusHint(status: Listing['status'], business: BusinessSummary | undefined): string {
  switch (status) {
    case 'DRAFT':
      return 'Solo la ve tu organización.';
    case 'PENDING_REVIEW':
      return business?.status === 'ACTIVE'
        ? 'La revisaremos antes de mostrarla, porque el texto parece tener un enlace.'
        : 'Se mostrará cuando el negocio esté verificado y la publicación, revisada.';
    case 'PUBLISHED':
      return 'Visible en el marketplace.';
    case 'PAUSED':
      return 'No se ve en el marketplace, pero ocupa un cupo.';
    case 'REJECTED':
      return 'Corrígela para poder publicarla.';
    case 'SUSPENDED':
      return 'La plataforma la retiró del marketplace.';
    case 'ARCHIVED':
      return 'Ya no se puede publicar ni editar.';
  }
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="break-words whitespace-pre-line">{children}</dd>
    </div>
  );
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
      </div>
      {listing.statusReason && (
        <Alert tone="warning" title="Motivo de la revisión">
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

      <ListingPhotos orgId={organization.id} listing={listing} canEdit={canEdit} />

      <Card className="grid gap-4">
        <h2 className="font-semibold">
          {listing.type === 'PRODUCT' ? 'Precio y disponibilidad' : 'Precio'}
        </h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          {listing.type === 'PRODUCT' ? (
            <>
              <Fact label="Precio">{describePrice(listing.offer)}</Fact>
              <Fact label="Se vende por">{UNIT_LABELS[listing.offer.unit]}</Fact>
              <Fact label="Disponibilidad">{AVAILABILITY_LABELS[listing.offer.availability]}</Fact>
            </>
          ) : (
            <>
              <Fact label="Precio">
                {describePrice({
                  priceType: listing.offer.pricingModel,
                  priceAmount: listing.offer.priceAmount,
                })}
              </Fact>
              <Fact label="Visita">
                {listing.offer.visitFeeAmount === null
                  ? 'Sin informar'
                  : listing.offer.visitFeeAmount === 0
                    ? 'Gratis'
                    : formatPesos(listing.offer.visitFeeAmount)}
              </Fact>
            </>
          )}
          <Fact label="Informado el">{date.format(new Date(listing.lastConfirmedAt))}</Fact>
        </dl>
        {listing.type === 'PRODUCT' && <AvailabilityNotice />}
        {canEdit && <ConfirmOffer orgId={organization.id} listingId={listing.id} />}
      </Card>

      <Card className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Información</h2>
          {canEdit && (
            <ButtonLink
              href={`/panel/${organization.id}/publicaciones/${listing.id}/editar`}
              variant="secondary"
            >
              Editar publicación
            </ButtonLink>
          )}
        </div>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label="Tipo">{TYPE_LABELS[listing.type]}</Fact>
          <Fact label="Negocio">{business?.name ?? 'Negocio archivado'}</Fact>
          <Fact label="Categoría">
            {categories.find(({ id }) => id === listing.categoryId)?.name ?? 'Categoría retirada'}
          </Fact>
          {listing.type === 'PRODUCT' ? (
            <>
              <Fact label="Marca">{listing.brand ?? 'Sin informar'}</Fact>
              <Fact label="Referencia o modelo">{listing.modelReference ?? 'Sin informar'}</Fact>
            </>
          ) : (
            <Fact label="Servicio">
              {serviceTypes.find(({ id }) => id === listing.offer.serviceTypeId)?.name ??
                'Servicio retirado'}
            </Fact>
          )}
          <Fact label="Código interno">{listing.externalRef ?? 'Sin informar'}</Fact>
          <Fact label="Descripción">{listing.description ?? 'Sin informar'}</Fact>
        </dl>
      </Card>
    </PanelShell>
  );
}
