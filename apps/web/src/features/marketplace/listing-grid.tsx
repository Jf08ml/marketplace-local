import type { NearbyResults, PublicListingCard, SearchResults } from '@marketplace/contracts';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { AvailabilityNotice } from '@/features/catalog/availability-notice';
import { AVAILABILITY_LABELS, TYPE_LABELS } from '@/features/listings/labels';
import { describePrice } from '@/features/listings/price';
import { describeDistance } from './near';
import { VerifiedBadge } from './verified-badge';

type Nearness = NearbyResults['items'][number]['near'];

function describeNear({ distanceM, approximate, coverage }: Nearness): string | null {
  const parts = [
    distanceM !== null &&
      `Sede ${describeDistance(distanceM, approximate)}${approximate ? ' (aproximada)' : ''}`,
    coverage === 'COVERED' && 'Atiende esta zona',
    coverage === 'ASK' && 'Pregunta si llega hasta tu zona',
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

function ListingCard({
  listing,
  showBusiness,
  eager,
}: {
  listing: PublicListingCard & { near?: Nearness };
  showBusiness: boolean;
  eager: boolean;
}) {
  const near = listing.near && describeNear(listing.near);
  return (
    <Card className="relative flex h-full gap-4 p-4">
      {listing.cover ? (
        // La API ya entrega tres tamaños: no hace falta el optimizador de Next.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={listing.cover.small}
          alt=""
          width={96}
          height={96}
          loading={eager ? 'eager' : 'lazy'}
          className="size-24 shrink-0 rounded-xl border border-line object-cover"
        />
      ) : (
        <div
          aria-hidden
          className="grid size-24 shrink-0 place-items-center rounded-xl border border-dashed border-line text-xs text-muted"
        >
          Sin foto
        </div>
      )}
      <div className="grid min-w-0 content-start gap-1">
        <h3 className="font-semibold leading-snug break-words">
          <Link
            href={`/p/${listing.slug}`}
            className="after:absolute after:inset-0 after:rounded-card hover:underline"
          >
            {listing.title}
          </Link>
        </h3>
        <p className="font-bold">{describePrice(listing)}</p>
        <div className="flex flex-wrap gap-2">
          <Badge tone={listing.type === 'SERVICE' ? 'accent' : 'neutral'}>
            {TYPE_LABELS[listing.type]}
          </Badge>
          {listing.availability && listing.availability !== 'UNKNOWN' && (
            <Badge tone={listing.availability === 'IN_STOCK' ? 'brand' : 'neutral'}>
              {AVAILABILITY_LABELS[listing.availability]}
            </Badge>
          )}
        </div>
        {showBusiness && (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="min-w-0 break-words">{listing.business.name}</span>
            {listing.business.verified && <VerifiedBadge />}
          </p>
        )}
        {near && <p className="text-sm text-muted">{near}</p>}
      </div>
    </Card>
  );
}

/** Lista con «Ver más». `path` es la página donde está, sin la posición. */
export function ListingGrid({
  list,
  path,
  showBusiness = true,
}: {
  list: SearchResults | NearbyResults;
  path: string;
  showBusiness?: boolean;
}) {
  return (
    <div className="grid gap-4">
      {list.items.some((item) => item.type === 'PRODUCT') && <AvailabilityNotice />}
      <ul className="grid gap-3 sm:grid-cols-2">
        {list.items.map((listing, index) => (
          <li key={listing.slug}>
            <ListingCard listing={listing} showBusiness={showBusiness} eager={index < 4} />
          </li>
        ))}
      </ul>
      {list.nextCursor && (
        <ButtonLink
          href={`${path}${path.includes('?') ? '&' : '?'}desde=${list.nextCursor}`}
          rel="nofollow"
          variant="secondary"
          size="lg"
          className="justify-self-center"
        >
          Ver más publicaciones
        </ButtonLink>
      )}
    </div>
  );
}
