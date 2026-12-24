import type { Metadata } from 'next';
import type { Category, City, Neighborhood } from '@marketplace/contracts';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SelectField, TextField } from '@/components/ui/field';
import { ListingGrid } from '@/features/marketplace/listing-grid';
import {
  loadCategories,
  loadCategoriesWithListings,
  loadCities,
  loadNeighborhoods,
  searchListings,
} from '@/features/marketplace/load-public';
import { RecordSearch } from '@/features/marketplace/record-visit';
import { SearchBox } from '@/features/marketplace/search-box';
import {
  AVAILABILITY_OPTIONS,
  first,
  readSearch,
  searchPath,
  suggestCategories,
  TYPE_OPTIONS,
  type SearchParams,
} from '@/features/marketplace/search-filters';

type Props = PageProps<'/buscar'>;

/** Nunca se indexa: hereda el «no indexar» general (documento 03, §4). */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const q = first((await searchParams).q).slice(0, 60);
  return { title: q ? `${q} · Buscar` : 'Buscar' };
}

export default async function SearchPage({ searchParams }: Props) {
  const params = await searchParams;
  const [cities, categories] = await Promise.all([loadCities(), loadCategories()]);
  const city = cities.find((item) => item.slug === first(params.ciudad)) ?? cities[0];
  if (!city) throw new Error('No hay ciudades activas.');
  const neighborhoods = await loadNeighborhoods(city.slug);
  const { q, active, priceError, input } = readSearch(params, { city, categories, neighborhoods });
  const list = q && !priceError ? await searchListings(input) : null;
  // Con una sola ciudad, la dirección no la necesita.
  const cityParam = cities.length > 1 ? city.slug : null;
  const isNextPage = 'cursor' in input;
  const suggestions =
    list && !list.items.length && !isNextPage
      ? suggestCategories(categories, await loadCategoriesWithListings(city.slug), input.category)
      : [];

  return (
    <div className="mx-auto grid max-w-3xl gap-6 px-4 py-6">
      <h1 className="text-2xl font-bold break-words text-balance sm:text-3xl">
        {q ? `Resultados para «${q}»` : `Buscar en ${city.name}`}
      </h1>

      {priceError && <Alert tone="error">{priceError}</Alert>}

      {/* La clave lo rellena de nuevo al quitar un filtro, que no recarga la página. */}
      <form
        key={searchPath(q, cityParam, active)}
        action="/buscar"
        role="search"
        className="grid gap-3"
      >
        <SearchBox value={q} />
        <details open={priceError !== null} className="rounded-card border border-line bg-white">
          <summary className="min-h-11 cursor-pointer px-4 py-2.5 font-semibold">
            Filtros{active.length > 0 && ` (${active.length})`}
          </summary>
          <Filters
            params={params}
            city={city}
            cities={cities}
            categories={categories}
            neighborhoods={neighborhoods}
          />
        </details>
      </form>

      {q && active.length > 0 && (
        <ul aria-label="Filtros puestos" className="flex flex-wrap gap-2">
          {active.map((filter) => (
            <li key={filter.name}>
              <Link
                href={searchPath(
                  q,
                  cityParam,
                  active.filter((item) => item !== filter),
                )}
                rel="nofollow"
                prefetch={false}
                aria-label={`Quitar filtro: ${filter.label}`}
                className="flex min-h-11 items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-semibold hover:bg-brand-50"
              >
                {filter.label} <span aria-hidden>×</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {list &&
        (list.items.length > 0 ? (
          <section className="grid gap-4">
            <h2 className="sr-only">Publicaciones</h2>
            <ListingGrid list={list} path={searchPath(q, cityParam, active)} />
          </section>
        ) : (
          <Card className="grid justify-items-start gap-4">
            <p className="break-words">
              {isNextPage
                ? 'No hay más resultados.'
                : active.length > 0
                  ? 'No encontramos publicaciones con esas palabras y esos filtros.'
                  : 'No encontramos publicaciones con esas palabras. Prueba con menos palabras o con otro nombre.'}
            </p>
            {(isNextPage || active.length > 0) && (
              <ButtonLink
                href={searchPath(q, cityParam, isNextPage ? active : [])}
                rel="nofollow"
                variant="secondary"
              >
                {isNextPage ? 'Ver desde el principio' : 'Quitar los filtros'}
              </ButtonLink>
            )}
          </Card>
        ))}

      {list && !isNextPage && <RecordSearch search={input} results={list.items.length} />}

      {suggestions.length > 0 && (
        <nav aria-labelledby="sugerencias" className="grid gap-3">
          <h2 id="sugerencias" className="text-lg font-bold">
            Explora por categoría
          </h2>
          <ul className="flex flex-wrap gap-2">
            {suggestions.map(({ slug, name }) => (
              <li key={slug}>
                <Link
                  href={`/${city.slug}/${slug}`}
                  className="flex min-h-11 items-center rounded-full border border-line bg-white px-4 text-sm font-semibold hover:bg-brand-50"
                >
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}

function Filters({
  params,
  city,
  cities,
  categories,
  neighborhoods,
}: {
  params: SearchParams;
  city: City;
  cities: City[];
  categories: Category[];
  neighborhoods: Neighborhood[];
}) {
  return (
    <div className="grid gap-4 border-t border-line p-4 sm:grid-cols-2">
      {cities.length > 1 && (
        <SelectField
          label="Ciudad"
          name="ciudad"
          defaultValue={city.slug}
          hint="Al cambiarla, busca de nuevo para ver sus barrios."
        >
          {cities.map(({ slug, name }) => (
            <option key={slug} value={slug}>
              {name}
            </option>
          ))}
        </SelectField>
      )}
      <SelectField label="Categoría" name="categoria" defaultValue={first(params.categoria)}>
        <option value="">Todas</option>
        {categories
          .filter((category) => category.parentId === null)
          .map((parent) => (
            <optgroup key={parent.slug} label={parent.name}>
              <option value={parent.slug}>Todo en {parent.name}</option>
              {categories
                .filter((category) => category.parentId === parent.id)
                .map(({ slug, name }) => (
                  <option key={slug} value={slug}>
                    {name}
                  </option>
                ))}
            </optgroup>
          ))}
      </SelectField>
      <SelectField label="Tipo" name="tipo" defaultValue={first(params.tipo)}>
        <option value="">Productos y servicios</option>
        <Options items={TYPE_OPTIONS} />
      </SelectField>
      <TextField
        label="Precio mínimo"
        name="minimo"
        inputMode="numeric"
        autoComplete="off"
        maxLength={20}
        defaultValue={first(params.minimo)}
        hint="No aparece lo que no tiene precio."
      />
      <TextField
        label="Precio máximo"
        name="maximo"
        inputMode="numeric"
        autoComplete="off"
        maxLength={20}
        defaultValue={first(params.maximo)}
      />
      <SelectField
        label="Disponibilidad"
        name="disponibilidad"
        defaultValue={first(params.disponibilidad)}
        hint="Solo de productos. Es general del negocio, no de una sede."
      >
        <option value="">Cualquiera</option>
        <Options items={AVAILABILITY_OPTIONS} />
      </SelectField>
      <SelectField
        label="Barrio"
        name="barrio"
        defaultValue={first(params.barrio)}
        hint="Negocios que muestran estar allí o dicen atenderlo."
      >
        <option value="">Todos</option>
        <Options items={neighborhoods.map(({ slug, name }) => [slug, name])} />
      </SelectField>
      <div className="sm:col-span-2">
        <Button type="submit">Aplicar filtros</Button>
      </div>
    </div>
  );
}

const Options = ({ items }: { items: [string, string][] }) =>
  items.map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
