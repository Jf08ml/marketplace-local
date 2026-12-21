import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Button, ButtonLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { AvailabilityNotice } from '@/features/catalog/availability-notice';
import { availabilityLabel, businessOf, listings } from '@/features/sketches/sample-data';
import { assertSketchesVisible } from '@/features/sketches/visibility';

export const metadata: Metadata = { title: 'Publicación (boceto)' };

export default async function ListingSketch({ params }: { params: Promise<{ id: string }> }) {
  assertSketchesVisible();
  const { id } = await params;
  const listing = listings.find((item) => item.id === id);
  if (!listing) notFound();
  const business = businessOf(listing);
  const isService = listing.kind === 'SERVICE';

  return (
    <div className="mx-auto grid max-w-3xl gap-5 px-4 py-6">
      <div className="grid aspect-[4/3] place-items-center rounded-card border border-dashed border-line bg-white text-muted sm:aspect-[16/7]">
        Foto del producto
      </div>
      <div className="grid gap-2">
        <div className="flex flex-wrap gap-2">
          <Badge tone={isService ? 'accent' : 'neutral'}>{listing.category}</Badge>
          {listing.availability && (
            <Badge tone="brand">{availabilityLabel[listing.availability]}</Badge>
          )}
        </div>
        <h1 className="text-2xl font-bold text-balance">{listing.title}</h1>
        <p className="text-2xl font-bold">{listing.price}</p>
        {!isService && <AvailabilityNotice />}
        <p>{listing.description}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {/* En el boceto los botones no abren WhatsApp ni el mapa. */}
        <Button size="lg">Escribir por WhatsApp</Button>
        {isService ? (
          <ButtonLink href="/bocetos/cotizacion" size="lg" variant="secondary">
            Pedir cotización
          </ButtonLink>
        ) : (
          <Button size="lg" variant="secondary">
            Cómo llegar
          </Button>
        )}
      </div>

      <Card className="grid gap-2">
        <h2 className="font-semibold">
          {business.name} {business.verified && <Badge tone="brand">Verificado</Badge>}
        </h2>
        {business.verified && (
          <p className="text-sm text-muted">
            Verificado: comprobamos su identidad y su contacto. No certifica calidad ni garantía.
          </p>
        )}
        <p className="text-sm">
          {business.neighborhood} · a {business.distanceKm.toLocaleString('es-CO')} km
          {business.approximate && ' (ubicación aproximada)'}
        </p>
        <p className="text-sm text-muted">{business.hours}</p>
      </Card>
      <p className="text-center text-sm">
        <button type="button" className="font-semibold text-muted underline">
          Reportar esta publicación
        </button>
      </p>
    </div>
  );
}
