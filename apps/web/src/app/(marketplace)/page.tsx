import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { ButtonLink } from '@/components/ui/button';
import { loadCategories, loadCities } from '@/features/marketplace/load-public';
import { SearchBox } from '@/features/marketplace/search-box';
import { sketchesHidden } from '@/features/sketches/visibility';
import { publicMetadata } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  return publicMetadata({ path: '/' });
}

export default async function HomePage() {
  // SITE_URL, HIDE_SKETCHES y la API se leen en ejecución, no al compilar.
  await connection();
  // La portada sigue sirviendo si la API no responde.
  const [cities, categories] = await Promise.all([loadCities(), loadCategories()]).catch(
    () => [[], []] as const,
  );
  const main = categories.filter((category) => category.parentId === null);

  return (
    <div className="mx-auto grid max-w-3xl gap-10 px-4 py-10 sm:py-14">
      <div className="grid gap-4">
        <h1 className="text-3xl font-bold text-balance sm:text-4xl">
          Encuentra productos y servicios de negocios de Neiva
        </h1>
        <p className="text-lg text-muted">
          Busca o explora por categoría. El sitio está en construcción: todavía hay pocos negocios.
        </p>
        <form action="/buscar" role="search">
          <SearchBox />
        </form>
      </div>

      {main.length > 0 &&
        cities.map((city) => (
          <section key={city.slug} className="grid gap-4">
            <h2 className="text-xl font-bold">Categorías en {city.name}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {main.map((category) => (
                <li key={category.slug}>
                  <Link
                    href={`/${city.slug}/${category.slug}`}
                    className="flex min-h-14 items-center rounded-card border border-line bg-white px-5 py-3 font-semibold hover:bg-brand-50"
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}

      <section className="grid gap-3">
        <h2 className="text-xl font-bold">¿Tienes un negocio?</h2>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/registro" size="lg">
            Crear cuenta
          </ButtonLink>
          {!sketchesHidden() && (
            <ButtonLink href="/bocetos" size="lg" variant="secondary">
              Ver bocetos
            </ButtonLink>
          )}
        </div>
      </section>
    </div>
  );
}
