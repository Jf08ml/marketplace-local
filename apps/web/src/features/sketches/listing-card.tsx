import Link from 'next/link';
import { Badge, Card } from '@/components/ui/card';
import { AvailabilityNotice } from '@/features/catalog/availability-notice';
import { availabilityLabel, businessOf, type SampleListing } from './sample-data';

export function ListingCard({ listing }: { listing: SampleListing }) {
  const business = businessOf(listing);
  return (
    <Card className="grid gap-2 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={listing.kind === 'SERVICE' ? 'accent' : 'neutral'}>
          {listing.kind === 'SERVICE' ? 'Servicio' : 'Producto'}
        </Badge>
        {listing.availability && (
          <Badge tone="brand">{availabilityLabel[listing.availability]}</Badge>
        )}
      </div>
      <h2 className="text-lg font-semibold leading-snug">
        <Link
          href={`/bocetos/publicacion/${listing.id}`}
          className="after:absolute after:inset-0 after:rounded-card hover:underline"
        >
          {listing.title}
        </Link>
      </h2>
      <p className="text-lg font-bold">{listing.price}</p>
      <p className="text-sm">
        {business.name} {business.verified && <Badge tone="brand">Verificado</Badge>}
      </p>
      <p className="text-sm text-muted">
        {business.neighborhood} · a {business.distanceKm.toLocaleString('es-CO')} km
        {business.approximate && ' (ubicación aproximada)'}
      </p>
      {listing.kind === 'PRODUCT' && <AvailabilityNotice />}
    </Card>
  );
}
