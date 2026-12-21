import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { listings } from '@/features/sketches/sample-data';
import { assertSketchesVisible } from '@/features/sketches/visibility';

export const metadata: Metadata = { title: 'Panel (boceto)' };

const status = { p1: 'Publicada', p3: 'Borrador', p2: 'En revisión' } as Record<string, string>;

export default function PanelSketch() {
  assertSketchesVisible();
  const own = listings.filter((listing) => listing.businessId !== 'b3');
  return (
    <div className="mx-auto grid max-w-4xl gap-5 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Panel de</p>
          <h1 className="text-2xl font-bold">Ferretería El Ejemplo</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/bocetos/panel/importar" variant="secondary">
            Importar archivo
          </ButtonLink>
          <ButtonLink href="/bocetos/panel/nueva">Nueva publicación</ButtonLink>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ['Publicaciones activas', '2 de 200', 'Programa Fundadores'],
          ['Clics en WhatsApp', '14', 'Últimos 30 días · intención, no ventas'],
          ['Solicitudes nuevas', '1', 'Responde en 4 horas hábiles'],
        ].map(([label, value, note]) => (
          <Card key={label} className="grid gap-1 p-4">
            <p className="text-sm text-muted">{label}</p>
            <p className="text-2xl font-bold">{value}</p>
            <p className="text-xs text-muted">{note}</p>
          </Card>
        ))}
      </div>
      <Card className="p-0">
        <h2 className="border-b border-line p-4 font-semibold">Publicaciones</h2>
        <ul className="divide-y divide-line">
          {own.map((listing) => (
            <li key={listing.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
              <div>
                <p className="font-semibold">{listing.title}</p>
                <p className="text-sm text-muted">{listing.price}</p>
              </div>
              <Badge
                tone={
                  status[listing.id] === 'Publicada'
                    ? 'brand'
                    : status[listing.id] === 'En revisión'
                      ? 'warning'
                      : 'neutral'
                }
              >
                {status[listing.id]}
              </Badge>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
