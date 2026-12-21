import type { Metadata } from 'next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { assertSketchesVisible } from '@/features/sketches/visibility';

export const metadata: Metadata = { title: 'Importar (boceto)' };

const rows = [
  {
    line: 2,
    code: 'TB-12',
    title: 'Tubo PVC presión 1/2" × 6 m',
    price: '18500',
    result: 'Se actualiza',
  },
  {
    line: 3,
    code: 'TB-20',
    title: 'Tubo PVC sanitario 2" × 3 m',
    price: '$ 27.000',
    result: 'Nueva',
  },
  { line: 4, code: '', title: 'Codo PVC 1/2"', price: '1.200', result: 'Nueva' },
  { line: 5, code: 'PT-01', title: '', price: '45000', result: 'Error: falta el nombre' },
  {
    line: 6,
    code: 'PT-02',
    title: 'Pintura vinilo blanca',
    price: '45.000,5',
    result: 'Error: precio ambiguo',
  },
];

export default function ImportSketch() {
  assertSketchesVisible();
  return (
    <div className="mx-auto grid max-w-4xl gap-5 px-4 py-6">
      <div>
        <h1 className="text-2xl font-bold">Revisar importación</h1>
        <p className="mt-1 text-muted">
          inventario-ejemplo.xlsx · aún no se cambió nada en tus publicaciones.
        </p>
      </div>
      <Alert tone="warning" title="3 filas válidas y 2 con errores">
        Puedes importar las válidas ahora y corregir las demás después.
      </Alert>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <caption className="sr-only">Vista previa de las filas del archivo</caption>
          <thead className="border-b border-line bg-stone-50">
            <tr>
              {['Fila', 'Código', 'Nombre', 'Precio', 'Resultado'].map((header) => (
                <th key={header} scope="col" className="p-3 font-semibold">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.line}>
                <td className="p-3">{row.line}</td>
                <td className="p-3">{row.code || '—'}</td>
                <td className="p-3">{row.title || '—'}</td>
                <td className="p-3">{row.price}</td>
                <td className="p-3">
                  <Badge tone={row.result.startsWith('Error') ? 'warning' : 'brand'}>
                    {row.result}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div className="flex flex-wrap gap-3">
        <Button size="lg">Importar 3 filas válidas</Button>
        <Button size="lg" variant="secondary">
          Descargar errores
        </Button>
        <Button size="lg" variant="ghost">
          Cancelar
        </Button>
      </div>
    </div>
  );
}
