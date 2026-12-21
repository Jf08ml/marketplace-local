import type { Metadata } from 'next';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { assertSketchesVisible } from '@/features/sketches/visibility';

export const metadata: Metadata = { title: 'Cotizaciones (boceto)' };

const quotes = [
  {
    business: 'Técnico de Prueba',
    verified: true,
    total: '$ 85.000',
    items: ['Visita y diagnóstico', 'Cambio de empaque y ajuste'],
    validity: 'Vigente hasta el viernes',
  },
  {
    business: 'Plomería Ficticia',
    verified: false,
    total: '$ 120.000',
    items: ['Visita', 'Cambio de llave completa (incluye llave)'],
    validity: 'Vigente 3 días',
  },
];

export default function QuotesSketch() {
  assertSketchesVisible();
  return (
    <div className="mx-auto grid max-w-xl gap-5 px-4 py-6">
      <div>
        <Badge tone="brand">Con cotizaciones</Badge>
        <h1 className="mt-2 text-2xl font-bold">Gotea la llave del lavaplatos</h1>
        <p className="mt-1 text-muted">
          Enviada a 4 técnicos · 2 cotizaron · vence en 7 días si no eliges.
        </p>
      </div>
      <ul className="grid gap-3">
        {quotes.map((quote) => (
          <li key={quote.business}>
            <Card className="grid gap-3">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-semibold">
                  {quote.business} {quote.verified && <Badge tone="brand">Verificado</Badge>}
                </h2>
                <p className="text-xl font-bold">{quote.total}</p>
              </div>
              <ul className="list-disc pl-5 text-sm">
                {quote.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <p className="text-sm text-muted">{quote.validity}</p>
              <details className="rounded-xl border border-line p-3">
                <summary className="cursor-pointer font-semibold text-brand-700">
                  Aceptar esta cotización
                </summary>
                <div className="mt-3 grid gap-3 text-sm">
                  <p>
                    {quote.business} verá tu <strong>dirección</strong> y tu{' '}
                    <strong>teléfono</strong> para coordinar el servicio. Las demás cotizaciones se
                    rechazarán.
                  </p>
                  <p className="text-muted">
                    El pago se acuerda directamente con el técnico; la plataforma no recibe dinero.
                  </p>
                  <Button>Confirmar y compartir mis datos</Button>
                </div>
              </details>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
