import type { Category, Listing, ServiceType } from '@marketplace/contracts';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Fact } from '@/components/ui/fact';
import { AvailabilityNotice } from '@/features/catalog/availability-notice';
import { AVAILABILITY_LABELS, TYPE_LABELS, UNIT_LABELS } from './labels';
import { ConfirmOffer } from './listing-actions';
import { ListingPhotos } from './listing-photos';
import { describePrice, formatPesos } from './price';

const date = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Bogota',
});

/** Fotos, precio e información. Con `canEdit`, también los controles para cambiarlos. */
export function ListingDetails({
  orgId,
  listing,
  businessName,
  canEdit,
  categories,
  serviceTypes,
}: {
  orgId: string;
  listing: Listing;
  businessName: string;
  canEdit: boolean;
  categories: Category[];
  serviceTypes: ServiceType[];
}) {
  return (
    <>
      <ListingPhotos orgId={orgId} listing={listing} canEdit={canEdit} />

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
        {canEdit && <ConfirmOffer orgId={orgId} listingId={listing.id} />}
      </Card>

      <Card className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Información</h2>
          {canEdit && (
            <ButtonLink
              href={`/panel/${orgId}/publicaciones/${listing.id}/editar`}
              variant="secondary"
            >
              Editar publicación
            </ButtonLink>
          )}
        </div>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label="Tipo">{TYPE_LABELS[listing.type]}</Fact>
          <Fact label="Negocio">{businessName}</Fact>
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
    </>
  );
}
