import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { TextArea, TextField } from '@/components/ui/field';
import { assertSketchesVisible } from '@/features/sketches/visibility';

export const metadata: Metadata = { title: 'Pedir cotización (boceto)' };

// Sin <form>: lo que se escriba en el boceto no se envía a ninguna parte.
export default function QuoteRequestSketch() {
  assertSketchesVisible();
  return (
    <div className="mx-auto grid max-w-xl gap-5 px-4 py-6">
      <div>
        <h1 className="text-2xl font-bold">Pedir cotización</h1>
        <p className="mt-1 text-muted">
          Plomería · la recibirán hasta 5 técnicos que atienden tu barrio.
        </p>
      </div>
      <Card className="grid gap-4">
        <h2 className="font-semibold">1. ¿Qué necesitas?</h2>
        <TextArea
          label="Describe el problema"
          placeholder="Ej.: gotea la llave del lavaplatos desde ayer"
        />
        <div className="grid h-24 place-items-center rounded-xl border border-dashed border-line text-sm text-muted">
          Agregar fotos (opcional)
        </div>
        <TextField
          label="Barrio"
          defaultValue="Centro"
          hint="Los técnicos ven solo el barrio y las fotos."
        />
      </Card>
      <Card className="grid gap-4">
        <h2 className="font-semibold">2. Datos privados</h2>
        <Alert tone="info">
          Tu dirección y tu teléfono solo se comparten con el técnico cuya cotización aceptes. Antes
          de aceptar te mostramos qué datos verá.
        </Alert>
        <TextField label="Dirección" placeholder="Calle, número, apartamento" autoComplete="off" />
        <TextField label="Teléfono" inputMode="tel" placeholder="300 000 0000" autoComplete="off" />
      </Card>
      <p className="text-sm text-muted">
        Necesitas una cuenta con el correo confirmado. Si no la tienes, guardamos lo que escribiste
        mientras la creas.
      </p>
      <ButtonLink href="/bocetos/cotizacion/respuestas" size="lg" block>
        Enviar solicitud
      </ButtonLink>
    </div>
  );
}
