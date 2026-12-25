import type { Metadata } from 'next';
import { Card } from '@/components/ui/card';

export const metadata: Metadata = { title: 'Fuentes de los datos' };

const CC_BY_SA = {
  name: 'Creative Commons Atribución-CompartirIgual 4.0',
  url: 'https://creativecommons.org/licenses/by-sa/4.0/deed.es',
};
const ODBL = {
  name: 'Open Database License (ODbL) 1.0',
  url: 'https://opendatacommons.org/licenses/odbl/1-0/',
};

/** Las mismas de docs/fuentes-de-datos.md: se actualizan juntas. */
const SOURCES = [
  {
    data: 'Departamentos y municipios',
    author: 'DANE',
    license: CC_BY_SA,
    date: '22 de diciembre de 2026',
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
    license: CC_BY_SA,
    date: '22 de diciembre de 2026',
    links: [
      {
        name: 'Juntas de Acción Comunal 2022–2026',
        url: 'https://www.datos.gov.co/d/fip2-3q6w',
      },
      { name: 'Escenarios deportivos 2022', url: 'https://www.datos.gov.co/d/8thx-84fi' },
    ],
    changes: 'Unimos etapas de un mismo barrio, quitamos prefijos y corregimos la ortografía.',
  },
  {
    data: 'Punto central de algunos barrios de Neiva',
    author: '© Colaboradores de OpenStreetMap',
    license: ODBL,
    date: '24 de diciembre de 2026',
    links: [{ name: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' }],
    changes: 'Emparejamos los puntos con nuestra lista por nombre y comuna.',
  },
];

export default function SourcesPage() {
  return (
    <div className="mx-auto grid max-w-2xl gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold">Fuentes de los datos</h1>
      <p>
        Estos datos públicos vienen de terceros. Compartimos nuestra versión de cada uno con su
        misma licencia. Sus autores no respaldan este sitio.
      </p>
      {SOURCES.map(({ data, author, license, date, links, changes }) => (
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
          <p className="text-sm">
            Licencia:{' '}
            <a href={license.url} rel="license" className="text-brand-700 underline">
              {license.name}
            </a>
            . Consultado el {date}.
          </p>
          <p className="text-sm text-muted">Cambios: {changes}</p>
        </Card>
      ))}
    </div>
  );
}
