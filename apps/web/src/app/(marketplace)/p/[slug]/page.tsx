import type { PublicListing } from '@marketplace/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, Card } from '@/components/ui/card';
import { Fact } from '@/components/ui/fact';
import { AvailabilityNotice } from '@/features/catalog/availability-notice';
import { AVAILABILITY_LABELS, UNIT_LABELS } from '@/features/listings/labels';
import { describePrice, describeVisitFee, formatDate } from '@/features/listings/price';
import { Breadcrumbs } from '@/features/marketplace/breadcrumbs';
import { Gallery } from '@/features/marketplace/gallery';
import { loadListing } from '@/features/marketplace/load-public';
import { WhatsappButton, WhereItServes } from '@/features/marketplace/public-business';
import { RecordView } from '@/features/marketplace/record-visit';
import { ReportLink } from '@/features/marketplace/report-link';
import { VerifiedBadge, VerifiedNote } from '@/features/marketplace/verified-badge';
import { excerpt, publicMetadata } from '@/lib/site';

type Props = PageProps<'/p/[slug]'>;

const priceOf = (listing: PublicListing) =>
  describePrice(
    listing.type === 'PRODUCT'
      ? listing.offer
      : { priceType: listing.offer.pricingModel, priceAmount: listing.offer.priceAmount },
  );

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const listing = await loadListing((await params).slug);
  if (!listing) notFound();
  const { business } = listing;
  return publicMetadata({
    title: `${listing.title} · ${business.name}`,
    description: excerpt(
      `${priceOf(listing)}. ${listing.description ?? `${listing.category.name} en ${business.name}`}`,
    ),
    path: `/p/${listing.slug}`,
    image: listing.images[0]?.medium,
  });
}

export default async function ListingPage({ params }: Props) {
  const listing = await loadListing((await params).slug);
  if (!listing) notFound();
  const { business, category } = listing;

  return (
    <div className="mx-auto grid max-w-3xl gap-6 px-4 py-6">
      <Breadcrumbs
        items={
          business.city
            ? [{ name: category.name, href: `/${business.city.slug}/${category.slug}` }]
            : []
        }
      />
      <Gallery images={listing.images} title={listing.title} />

      <div className="grid gap-3">
        <h1 className="text-2xl font-bold text-balance break-words">{listing.title}</h1>
        <p className="text-2xl font-bold">
          {priceOf(listing)}
          {listing.type === 'PRODUCT' &&
            listing.offer.priceAmount !== null &&
            listing.offer.unit !== 'OTHER' && (
              <span className="text-base font-normal text-muted">
                {' '}
                por {UNIT_LABELS[listing.offer.unit].toLowerCase()}
              </span>
            )}
        </p>
        {listing.type === 'PRODUCT' && (
          <>
            <p>
              <Badge tone={listing.offer.availability === 'IN_STOCK' ? 'brand' : 'neutral'}>
                {listing.offer.availability === 'UNKNOWN'
                  ? 'Disponibilidad sin informar'
                  : AVAILABILITY_LABELS[listing.offer.availability]}
              </Badge>
            </p>
            <AvailabilityNotice />
          </>
        )}
        <p className="text-sm text-muted">
          Informado por el negocio el {formatDate(listing.lastConfirmedAt)}.
        </p>
        {listing.description && (
          <p className="break-words whitespace-pre-line">{listing.description}</p>
        )}
      </div>

      <WhatsappButton business={business} listing={listing} />

      <Card>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label="Categoría">{category.name}</Fact>
          {listing.type === 'PRODUCT' ? (
            <>
              {listing.brand && <Fact label="Marca">{listing.brand}</Fact>}
              {listing.modelReference && (
                <Fact label="Referencia o modelo">{listing.modelReference}</Fact>
              )}
            </>
          ) : (
            <>
              {listing.serviceType && <Fact label="Servicio">{listing.serviceType}</Fact>}
              {listing.offer.visitFeeAmount !== null && (
                <Fact label="Visita">{describeVisitFee(listing.offer.visitFeeAmount)}</Fact>
              )}
            </>
          )}
        </dl>
      </Card>

      <section className="grid gap-2">
        <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold">
          <Link
            href={`/negocio/${business.slug}`}
            className="min-w-0 break-words text-brand-700 underline"
          >
            {business.name}
          </Link>
          {business.verified && <VerifiedBadge />}
        </h2>
        {business.verified && <VerifiedNote />}
      </section>
      <WhereItServes business={business} listing={listing} />
      <ReportLink type="LISTING" slug={listing.slug} />
      <RecordView business={business.slug} listing={listing.slug} />
    </div>
  );
}
