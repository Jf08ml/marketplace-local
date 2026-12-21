import type { Metadata } from 'next';
import Link from 'next/link';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListingCard } from '@/features/sketches/listing-card';
import { listings } from '@/features/sketches/sample-data';
import { assertSketchesVisible } from '@/features/sketches/visibility';

export const metadata: Metadata = { title: 'Buscar (boceto)' };

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export default async function SearchSketch({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  assertSketchesVisible();
  const q = ((await searchParams).q ?? '').slice(0, 80);
  const words = normalize(q).split(/\s+/).filter(Boolean);
  const results = listings.filter((listing) =>
    words.every((word) => normalize(`${listing.title} ${listing.category}`).includes(word)),
  );

  return (
    <div className="mx-auto grid max-w-3xl gap-5 px-4 py-6">
      <form role="search" action="/bocetos/buscar" className="flex gap-2">
        <label htmlFor="q" className="sr-only">
          ¿Qué necesitas?
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="¿Qué necesitas? Ej.: tubo pvc, plomero"
          className="min-h-12 flex-1 rounded-xl border border-line bg-white px-4 text-base"
        />
        <Button type="submit" size="lg">
          Buscar
        </Button>
      </form>

      <div className="flex flex-wrap gap-2 text-sm" aria-label="Filtros del boceto">
        {['Productos y servicios', 'Cerca de: Centro', 'Hasta 5 km', 'Categoría'].map((chip) => (
          <span
            key={chip}
            className="rounded-full border border-line bg-white px-3 py-1.5 font-semibold"
          >
            {chip}
          </span>
        ))}
      </div>

      {results.length > 0 ? (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted" role="status">
              {results.length} {results.length === 1 ? 'resultado' : 'resultados'} cerca de Centro
            </p>
            <details className="text-sm">
              <summary className="cursor-pointer font-semibold text-brand-700">Ver mapa</summary>
              <div className="mt-2 grid h-48 w-64 place-items-center rounded-card border border-dashed border-line bg-white p-4 text-center text-muted">
                Mapa pendiente de la prueba con direcciones de Neiva (S1-07)
              </div>
            </details>
          </div>
          <ul className="grid gap-3">
            {results.map((listing) => (
              <li key={listing.id} className="relative">
                <ListingCard listing={listing} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Card className="grid gap-3">
          <h1 className="text-lg font-semibold">No encontramos «{q || 'tu búsqueda'}»</h1>
          <p className="text-muted">Todavía ningún negocio lo publica. Puedes:</p>
          <ul className="grid gap-2">
            <li>
              <Link
                href="/bocetos/buscar?q=plomeria"
                className="font-semibold text-brand-700 underline"
              >
                Ver categorías parecidas: Plomería
              </Link>
            </li>
            <li>
              <ButtonLink href="/bocetos/cotizacion" variant="secondary">
                Pedir que te coticen
              </ButtonLink>
            </li>
          </ul>
        </Card>
      )}
    </div>
  );
}
