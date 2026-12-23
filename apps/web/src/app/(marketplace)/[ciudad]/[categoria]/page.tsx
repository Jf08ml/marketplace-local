import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ButtonLink } from '@/components/ui/button';
import { Breadcrumbs } from '@/features/marketplace/breadcrumbs';
import { ListingGrid } from '@/features/marketplace/listing-grid';
import {
  loadCategories,
  loadCities,
  loadListings,
  readCursor,
} from '@/features/marketplace/load-public';
import { publicMetadata } from '@/lib/site';

type Props = PageProps<'/[ciudad]/[categoria]'>;

/** La ciudad y la categoría deben existir y estar activas; si no, 404. */
const load = cache(async (citySlug: string, categorySlug: string, cursor: string | null) => {
  const [cities, categories] = await Promise.all([loadCities(), loadCategories()]);
  const city = cities.find((item) => item.slug === citySlug);
  const category = categories.find((item) => item.slug === categorySlug);
  if (!city || !category) notFound();
  const list = await loadListings({
    city: city.slug,
    category: category.slug,
    ...(cursor && { cursor }),
  });
  return {
    city,
    category,
    parent: categories.find((item) => item.id === category.parentId),
    children: categories.filter((item) => item.parentId === category.id),
    list,
    path: `/${city.slug}/${category.slug}`,
  };
});

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { ciudad, categoria } = await params;
  const cursor = readCursor((await searchParams).desde);
  const { city, category, list, path } = await load(ciudad, categoria, cursor);
  return publicMetadata({
    title: `${category.name} en ${city.name}`,
    description: `${category.name}: productos y servicios de negocios de ${city.name}, con precio y contacto.`,
    path,
    // Ni páginas vacías ni las siguientes de una lista, que cambian con cada publicación.
    index: list.items.length > 0 && cursor === null,
  });
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { ciudad, categoria } = await params;
  const cursor = readCursor((await searchParams).desde);
  const { city, category, parent, children, list, path } = await load(ciudad, categoria, cursor);

  return (
    <div className="mx-auto grid max-w-3xl gap-6 px-4 py-6">
      <Breadcrumbs
        items={parent ? [{ name: parent.name, href: `/${city.slug}/${parent.slug}` }] : []}
      />
      <h1 className="text-2xl font-bold text-balance sm:text-3xl">
        {category.name} en {city.name}
      </h1>

      {children.length > 0 && (
        <nav aria-label="Subcategorías">
          <ul className="flex flex-wrap gap-2">
            {children.map((item) => (
              <li key={item.slug}>
                <Link
                  href={`/${city.slug}/${item.slug}`}
                  className="flex min-h-11 items-center rounded-full border border-line bg-white px-4 text-sm font-semibold hover:bg-brand-50"
                >
                  {item.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {list.items.length > 0 ? (
        <section className="grid gap-4">
          <h2 className="sr-only">Publicaciones</h2>
          <ListingGrid list={list} path={path} />
        </section>
      ) : (
        <div className="grid justify-items-start gap-4">
          <p className="text-muted">
            {cursor
              ? 'No hay más publicaciones en esta categoría.'
              : 'Todavía no hay publicaciones en esta categoría.'}
          </p>
          <ButtonLink href={cursor ? path : '/'} variant="secondary">
            {cursor ? 'Ver desde el principio' : 'Ver otras categorías'}
          </ButtonLink>
        </div>
      )}
    </div>
  );
}
