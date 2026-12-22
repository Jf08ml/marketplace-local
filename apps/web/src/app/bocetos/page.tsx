import type { Metadata } from 'next';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { assertSketchesVisible } from '@/features/sketches/visibility';

export const metadata: Metadata = { title: 'Bocetos' };

const flows: { title: string; steps: [string, string][] }[] = [
  {
    title: 'Consumidor',
    steps: [
      ['Buscar un producto', '/bocetos/buscar?q=tubo'],
      ['Búsqueda sin resultados', '/bocetos/buscar?q=repuesto+de+licuadora'],
      ['Ficha de un producto', '/bocetos/publicacion/p1'],
      ['Pedir una cotización', '/bocetos/cotizacion'],
      ['Comparar y aceptar cotizaciones', '/bocetos/cotizacion/respuestas'],
    ],
  },
  {
    title: 'Comercio',
    steps: [
      ['Panel del negocio', '/bocetos/panel'],
      ['Crear una publicación', '/bocetos/panel/nueva'],
      ['Importar un archivo', '/bocetos/panel/importar'],
    ],
  },
  {
    title: 'Pruebas técnicas',
    steps: [['Prueba de Mapbox con lugares de Neiva (S1-07)', '/bocetos/prueba-mapa']],
  },
];

export default function SketchesIndex() {
  assertSketchesVisible();
  return (
    <div className="mx-auto grid max-w-3xl gap-6 px-4 py-10">
      <div>
        <h1 className="text-2xl font-bold">Bocetos de los flujos principales</h1>
        <p className="mt-2 text-muted">
          Para las entrevistas del documento 09: entregar el celular, pedir una tarea y observar sin
          explicar. No preguntar «¿te gusta?».
        </p>
      </div>
      {flows.map((flow) => (
        <Card key={flow.title}>
          <h2 className="font-semibold">{flow.title}</h2>
          <ol className="mt-3 grid list-decimal gap-2 pl-5">
            {flow.steps.map(([label, href]) => (
              <li key={href}>
                <Link href={href} className="font-semibold text-brand-700 underline">
                  {label}
                </Link>
              </li>
            ))}
          </ol>
        </Card>
      ))}
    </div>
  );
}
