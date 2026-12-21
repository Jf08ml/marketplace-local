import type { Metadata } from 'next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TextArea, TextField } from '@/components/ui/field';
import { assertSketchesVisible } from '@/features/sketches/visibility';

export const metadata: Metadata = { title: 'Nueva publicación (boceto)' };

export default function NewListingSketch() {
  assertSketchesVisible();
  return (
    <div className="mx-auto grid max-w-xl gap-5 px-4 py-6">
      <h1 className="text-2xl font-bold">Nueva publicación</h1>
      <Card className="grid gap-4">
        <fieldset className="grid gap-2">
          <legend className="text-sm font-semibold">¿Qué vas a publicar?</legend>
          <div className="flex gap-4">
            <label className="flex items-center gap-2">
              <input type="radio" name="kind" defaultChecked className="size-5 accent-brand-700" />{' '}
              Producto
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="kind" className="size-5 accent-brand-700" /> Servicio
            </label>
          </div>
        </fieldset>
        <TextField label="Nombre" placeholder="Ej.: Tubo PVC presión 1/2 × 6 m" />
        <TextField label="Categoría" placeholder="Plomería" />
        <TextField
          label="Marca y referencia (opcional)"
          hint="Ayuda a que te encuentren quienes buscan por referencia."
        />
        <TextField
          label="Precio"
          inputMode="numeric"
          placeholder="18.500"
          hint="Déjalo vacío para mostrar «Precio a consultar»."
        />
        <fieldset className="grid gap-2">
          <legend className="text-sm font-semibold">Disponibilidad</legend>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="availability"
              defaultChecked
              className="size-5 accent-brand-700"
            />{' '}
            Disponible
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="availability" className="size-5 accent-brand-700" /> Bajo
            pedido
          </label>
          <p className="text-sm text-muted">Es general del negocio: vale para todas tus sedes.</p>
        </fieldset>
        <TextArea label="Descripción" />
        <div className="grid h-24 place-items-center rounded-xl border border-dashed border-line text-sm text-muted">
          Agregar fotos
        </div>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">
        <Button variant="secondary" size="lg">
          Guardar borrador
        </Button>
        <Button size="lg">Publicar</Button>
      </div>
    </div>
  );
}
