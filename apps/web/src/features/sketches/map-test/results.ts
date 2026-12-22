import type { Coordinates } from '@/components/map';

/** Prueba S1-07: 20 lugares reales de Neiva, en tres grupos. */
export const KINDS = {
  negocio: { label: 'Negocio', target: 8 },
  barrio: { label: 'Barrio', target: 8 },
  lugar: { label: 'Lugar público', target: 4 },
} as const;

export type Kind = keyof typeof KINDS;
export type Answer = 'si' | 'no' | null;

export interface TestPoint {
  id: string;
  name: string;
  kind: Kind;
  /** Dirección o barrio tal como lo escribe la gente. Solo referencia: no se geocodifica. */
  reference: string;
  /** ¿Se identifican las calles a nivel de calle? */
  streets: Answer;
  /** ¿Se pudo ubicar el lugar correctamente a mano? */
  located: Answer;
  notes: string;
  /** Punto marcado. Solo en este navegador: no entra en el informe. */
  position: Coordinates | null;
}

export const TOTAL_POINTS = 20;
export const PASS_THRESHOLD = 16;

export interface Summary {
  total: number;
  evaluated: number;
  streetsYes: number;
  locatedYes: number;
  byKind: Record<Kind, number>;
  /** `null` mientras falten puntos por evaluar. */
  passed: boolean | null;
}

export function summarize(points: TestPoint[]): Summary {
  const byKind = { negocio: 0, barrio: 0, lugar: 0 } satisfies Record<Kind, number>;
  for (const point of points) byKind[point.kind]++;
  const evaluated = points.filter((p) => p.streets !== null && p.located !== null).length;
  const streetsYes = points.filter((p) => p.streets === 'si').length;
  const locatedYes = points.filter((p) => p.located === 'si').length;
  const complete = points.length >= TOTAL_POINTS && evaluated === points.length;
  return {
    total: points.length,
    evaluated,
    streetsYes,
    locatedYes,
    byKind,
    passed: complete ? streetsYes >= PASS_THRESHOLD && locatedYes >= PASS_THRESHOLD : null,
  };
}

const answerText = (answer: Answer) => (answer === 'si' ? 'Sí' : answer === 'no' ? 'No' : '—');
const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim() || '—';

/** Tabla en Markdown para pegar en docs/pruebas/s1-07-mapbox-neiva.md. Sin coordenadas. */
export function toMarkdown(points: TestPoint[]): string {
  const summary = summarize(points);
  const rows = points.map(
    (p, index) =>
      `| ${index + 1} | ${cell(p.name)} | ${KINDS[p.kind].label} | ${cell(p.reference)} | ${answerText(p.streets)} | ${answerText(p.located)} | ${cell(p.notes)} |`,
  );
  return [
    '| # | Lugar | Tipo | Referencia | Calles identificables | Ubicación correcta | Notas |',
    '| -: | --- | --- | --- | :-: | :-: | --- |',
    ...rows,
    '',
    `Calles identificables: ${summary.streetsYes}/${summary.total}. ` +
      `Ubicación correcta: ${summary.locatedYes}/${summary.total}. ` +
      `Umbral: ${PASS_THRESHOLD}/${TOTAL_POINTS} en cada criterio.`,
  ].join('\n');
}
