import type { Metadata } from 'next';
import { Card } from '@/components/ui/card';

export const metadata: Metadata = { title: 'Fuentes de los datos' };

const LICENSE = 'https://creativecommons.org/licenses/by-sa/4.0/deed.es';

/** Las mismas de docs/fuentes-de-datos.md: se actualizan juntas. */
const SOURCES = [
  {
    data: 'Departamentos y municipios',
    author: 'DANE',
    links: [
      {
        name: 'DIVIPOLA – Códigos municipios',
        url: 'https://www.datos.gov.co/d/gdxc-w37w',
      },
    ],
    changes: 'Ajustamos mayúsculas y minúsculas y añadimos un identificador para direcciones web.',
  },
  {
    data: 'Barrios de Neiva y su comuna',
    author: 'Alcaldía de Neiva',
    links: [
      {
        name: 'Juntas de Acción Comunal 2022–2026',
        url: 'https://www.datos.gov.co/d/fip2-3q6w',
      },
      { name: 'Escenarios deportivos 2022', url: 'https://www.datos.gov.co/d/8thx-84fi' },
    ],
    changes: 'Unimos etapas de un mismo barrio, quitamos prefijos y corregimos la ortografía.',
  },
];

export default function SourcesPage() {
  return (
    <div className="mx-auto grid max-w-2xl gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold">Fuentes de los datos</h1>
      <p>
        Estos datos públicos vienen de terceros, con licencia{' '}
        <a href={LICENSE} rel="license" className="text-brand-700 underline">
          Creative Commons Atribución-CompartirIgual 4.0
        </a>
        . Los consultamos el 22 de diciembre de 2026 y compartimos nuestra versión con la misma
        licencia. Las entidades no respaldan este sitio.
      </p>
      {SOURCES.map(({ data, author, links, changes }) => (
        <Card key={data} className="grid gap-2">
          <h2 className="font-semibold">{data}</h2>
          <p>
            {author}:{' '}
            {links.map(({ name, url }, index) => (
              <span key={url}>
                {index > 0 && ' y '}
                <a href={url} className="text-brand-700 underline">
                  {name}
                </a>
              </span>
            ))}
            .
          </p>
          <p className="text-sm text-muted">Cambios: {changes}</p>
        </Card>
      ))}
    </div>
  );
}
