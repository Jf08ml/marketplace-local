import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/features/marketplace/breadcrumbs';
import { ListingGrid } from '@/features/marketplace/listing-grid';
import { loadBusiness, loadListings, readCursor } from '@/features/marketplace/load-public';
import {
  ServiceProfile,
  WhatsappButton,
  WhereItServes,
} from '@/features/marketplace/public-business';
import { RecordView } from '@/features/marketplace/record-visit';
import { ReportLink } from '@/features/marketplace/report-link';
import { VerifiedBadge, VerifiedNote } from '@/features/marketplace/verified-badge';
import { excerpt, publicMetadata } from '@/lib/site';

type Props = PageProps<'/negocio/[slug]'>;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const business = await loadBusiness((await params).slug);
  if (!business) notFound();
  const categories = business.categories.map(({ name }) => name).join(', ');
  const place = business.city ? ` en ${business.city.name}` : '';
  return publicMetadata({
    title: business.name + place,
    description: excerpt(business.description ?? `${business.name}${place}. ${categories}`),
    path: `/negocio/${business.slug}`,
    image: business.logo?.medium,
    index: readCursor((await searchParams).desde) === null,
  });
}

export default async function BusinessPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const cursor = readCursor((await searchParams).desde);
  const [business, list] = await Promise.all([
    loadBusiness(slug),
    loadListings({ business: slug, ...(cursor && { cursor }) }),
  ]);
  if (!business) notFound();
  const { city, categories, logo } = business;

  return (
    <div className="mx-auto grid max-w-3xl gap-6 px-4 py-6">
      <Breadcrumbs
        items={
          city && categories[0]
            ? [{ name: categories[0].name, href: `/${city.slug}/${categories[0].slug}` }]
            : []
        }
      />
      <div className="flex items-center gap-4">
        {logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo.small}
            alt=""
            width={80}
            height={80}
            className="size-20 shrink-0 rounded-xl border border-line bg-white object-contain"
          />
        )}
        <div className="grid min-w-0 justify-items-start gap-2">
          <h1 className="max-w-full text-2xl font-bold break-words sm:text-3xl">{business.name}</h1>
          {business.verified && <VerifiedBadge />}
        </div>
      </div>
      {business.verified && <VerifiedNote />}
      {business.description && (
        <p className="break-words whitespace-pre-line">{business.description}</p>
      )}
      {categories.length > 0 && (
        <p className="text-sm text-muted">{categories.map(({ name }) => name).join(' · ')}</p>
      )}

      <WhatsappButton business={business} />
      <WhereItServes business={business} />
      <ServiceProfile business={business} />

      <section className="grid gap-3">
        <h2 className="text-lg font-bold">Publicaciones</h2>
        {list.items.length > 0 ? (
          <ListingGrid list={list} path={`/negocio/${business.slug}`} showBusiness={false} />
        ) : (
          <p className="text-muted">
            {cursor ? 'No hay más publicaciones.' : 'Este negocio todavía no tiene publicaciones.'}
          </p>
        )}
      </section>
      <ReportLink type="BUSINESS" slug={business.slug} />
      <RecordView business={business.slug} />
    </div>
  );
}
