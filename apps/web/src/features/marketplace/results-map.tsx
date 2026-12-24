'use client';

import type { SearchSites } from '@marketplace/contracts';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { NEIVA_VIEW, PointsMap, type Coordinates } from '@/components/map';
import { Badge, Card } from '@/components/ui/card';

type Site = SearchSites['sites'][number];

/** Varias sedes pueden compartir punto, sobre todo en el centro de un barrio. */
function groupByPoint(sites: Site[]) {
  const groups = Map.groupBy(sites, ({ position }) => `${position.latitude},${position.longitude}`);
  return [...groups].map(([id, items]) => ({ id, items }));
}

export function ResultsMap({ sites, origin }: { sites: Site[]; origin?: Coordinates }) {
  const [selected, setSelected] = useState<string | null>(null);
  const groups = useMemo(() => groupByPoint(sites), [sites]);
  const points = useMemo(
    () =>
      groups.map(({ id, items }) => ({
        id,
        position: items[0]!.position,
        label: items.length === 1 ? nameOf(items[0]!) : `${items.length} negocios en la misma zona`,
        approximate: items.every(({ approximate }) => approximate),
      })),
    [groups],
  );
  const chosen = groups.find(({ id }) => id === selected);

  return (
    <div className="grid gap-4">
      <PointsMap
        view={NEIVA_VIEW}
        points={points}
        origin={origin}
        selected={selected}
        onSelect={setSelected}
        label="Mapa de negocios encontrados"
      />
      <div aria-live="polite">
        {chosen && (
          <section className="grid gap-3 rounded-card border border-accent-700/40 bg-accent-50 p-3">
            <h3 className="font-semibold">En el punto que tocaste</h3>
            <SiteList sites={chosen.items} />
          </section>
        )}
      </div>
      <h3 className="font-semibold">Todos los negocios del mapa</h3>
      <SiteList sites={sites} />
    </div>
  );
}

const nameOf = ({ business, branch }: Site) =>
  branch ? `${business.name}, ${branch}` : business.name;

/** Dice qué publica el negocio, nunca qué hay en esa sede (CA-09). */
function SiteList({ sites }: { sites: Site[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {sites.map((site, index) => (
        <li key={`${site.business.slug}-${index}`}>
          <Card className="grid h-full content-start gap-1 p-4 text-sm">
            <p className="text-base font-semibold break-words">
              <Link href={`/negocio/${site.business.slug}`} className="hover:underline">
                {site.business.name}
              </Link>
            </p>
            {site.branch && <p className="break-words text-muted">{site.branch}</p>}
            {site.approximate && (
              <div>
                <Badge>Zona aproximada: centro del barrio</Badge>
              </div>
            )}
            <p className="mt-1">El negocio publica:</p>
            <ul className="grid">
              {site.listings.map(({ slug, title }) => (
                <li key={slug}>
                  <Link
                    href={`/p/${slug}`}
                    className="inline-block py-1 break-words text-brand-700 underline"
                  >
                    {title}
                  </Link>
                </li>
              ))}
            </ul>
            {site.total > site.listings.length && (
              <p className="text-muted">
                y {site.total - site.listings.length} más de tu búsqueda.
              </p>
            )}
          </Card>
        </li>
      ))}
    </ul>
  );
}
