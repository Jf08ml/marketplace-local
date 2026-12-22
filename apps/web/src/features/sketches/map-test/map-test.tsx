'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { LocationPicker, NEIVA_VIEW, type Coordinates, type MapView } from '@/components/map';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TextArea, TextField } from '@/components/ui/field';
import { cx } from '@/lib/cx';
import {
  KINDS,
  PASS_THRESHOLD,
  TOTAL_POINTS,
  summarize,
  toMarkdown,
  type Answer,
  type Kind,
  type TestPoint,
} from './results';

// Solo en este navegador. No se envía a ningún servidor.
const STORAGE_KEY = 'prueba-mapa-s1-07';

function load(): TestPoint[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function AnswerButtons({
  legend,
  value,
  onChange,
}: {
  legend: string;
  value: Answer;
  onChange: (value: Answer) => void;
}) {
  return (
    <fieldset className="grid gap-1.5">
      <legend className="text-sm font-semibold">{legend}</legend>
      <div className="flex gap-2">
        {(['si', 'no'] as const).map((option) => (
          <Button
            key={option}
            variant={value === option ? 'primary' : 'secondary'}
            aria-pressed={value === option}
            onClick={() => onChange(value === option ? null : option)}
          >
            {option === 'si' ? 'Sí' : 'No'}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

export default function MapTest() {
  // Este componente solo se carga en el navegador, así que puede leer localStorage al iniciar.
  const [points, setPoints] = useState<TestPoint[]>(load);
  const [selectedId, setSelectedId] = useState<string | null>(points[0]?.id ?? null);
  const [view, setView] = useState<MapView>(NEIVA_VIEW);
  const [draft, setDraft] = useState({ name: '', reference: '', kind: 'negocio' as Kind });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(points));
  }, [points]);

  const selected = points.find((p) => p.id === selectedId) ?? null;
  const summary = summarize(points);
  const markdown = useMemo(() => toMarkdown(points), [points]);

  function update(id: string, changes: Partial<TestPoint>) {
    setPoints((current) => current.map((p) => (p.id === id ? { ...p, ...changes } : p)));
  }

  function select(point: TestPoint) {
    setSelectedId(point.id);
    // Sin punto marcado, se vuelve a la ciudad completa: encontrarlo es parte de la prueba.
    setView(point.position ? { center: point.position, zoom: 17 } : { ...NEIVA_VIEW });
  }

  function add(event: FormEvent) {
    event.preventDefault();
    const name = draft.name.trim();
    if (!name) return;
    const point: TestPoint = {
      id: crypto.randomUUID(),
      name,
      kind: draft.kind,
      reference: draft.reference.trim(),
      streets: null,
      located: null,
      notes: '',
      position: null,
    };
    setPoints((current) => [...current, point]);
    setDraft({ ...draft, name: '', reference: '' });
    select(point);
  }

  function remove(id: string) {
    setPoints((current) => current.filter((p) => p.id !== id));
    if (selectedId === id) setSelectedId(null);
  }

  async function copy() {
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold">Prueba de Mapbox en Neiva (S1-07)</h1>
        <p className="mt-2 text-muted">
          ¿Puede un habitante o comerciante ubicar correctamente un negocio en Neiva? Añade 20
          lugares reales —8 negocios, 8 barrios y 4 lugares públicos—, búscalos en el mapa sin
          ayuda, márcalos y responde las dos preguntas. Sin domicilios particulares.
        </p>
        <p className="mt-1 text-sm text-muted">
          Los datos se guardan solo en este navegador. La búsqueda de direcciones escritas queda
          fuera de esta prueba.
        </p>
      </div>

      <Card className="grid gap-2" aria-live="polite">
        <h2 className="font-semibold">Resultado</h2>
        <p>
          Lugares: <strong>{summary.total}</strong>/{TOTAL_POINTS} (
          {(Object.keys(KINDS) as Kind[])
            .map(
              (kind) =>
                `${KINDS[kind].label.toLowerCase()} ${summary.byKind[kind]}/${KINDS[kind].target}`,
            )
            .join(', ')}
          ) · evaluados {summary.evaluated}
        </p>
        <p>
          Calles identificables: <strong>{summary.streetsYes}</strong> · Ubicación correcta:{' '}
          <strong>{summary.locatedYes}</strong> · Umbral: {PASS_THRESHOLD}/{TOTAL_POINTS} en cada
          uno
        </p>
        <p
          className={cx(
            'font-semibold',
            summary.passed === true && 'text-brand-700',
            summary.passed === false && 'text-danger-700',
          )}
        >
          {summary.passed === null
            ? 'Sin veredicto: faltan lugares o respuestas.'
            : summary.passed
              ? 'Aprueba los dos criterios.'
              : 'No alcanza el umbral: evaluar la alternativa (Google Maps).'}
        </p>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
        <div className="grid content-start gap-4">
          <Card>
            <form className="grid gap-3" onSubmit={add}>
              <h2 className="font-semibold">Añadir un lugar</h2>
              <TextField
                label="Nombre"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                required
                maxLength={80}
              />
              <TextField
                label="Dirección o barrio"
                hint="Como lo escribe la gente. Opcional."
                value={draft.reference}
                onChange={(e) => setDraft({ ...draft, reference: e.target.value })}
                maxLength={120}
              />
              <fieldset className="grid gap-1.5">
                <legend className="text-sm font-semibold">Tipo</legend>
                {(Object.keys(KINDS) as Kind[]).map((kind) => (
                  <label key={kind} className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="kind"
                      className="size-4 accent-brand-700"
                      checked={draft.kind === kind}
                      onChange={() => setDraft({ ...draft, kind })}
                    />
                    {KINDS[kind].label} ({summary.byKind[kind]}/{KINDS[kind].target})
                  </label>
                ))}
              </fieldset>
              <Button type="submit">Añadir</Button>
            </form>
          </Card>

          <Card>
            <h2 className="font-semibold">Lugares</h2>
            {points.length === 0 ? (
              <p className="mt-2 text-sm text-muted">Todavía no hay lugares.</p>
            ) : (
              <ol className="mt-2 grid gap-1">
                {points.map((point, index) => (
                  <li key={point.id}>
                    <button
                      type="button"
                      onClick={() => select(point)}
                      aria-current={point.id === selectedId ? 'true' : undefined}
                      className={cx(
                        'flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-sm',
                        point.id === selectedId ? 'bg-brand-50 font-semibold' : 'hover:bg-brand-50',
                      )}
                    >
                      <span>
                        {index + 1}. {point.name}
                      </span>
                      <span className="text-xs text-muted">
                        {point.streets && point.located ? 'evaluado' : KINDS[point.kind].label}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="grid content-start gap-4">
          <LocationPicker
            view={view}
            value={selected?.position ?? null}
            onChange={(position: Coordinates) => selected && update(selected.id, { position })}
            label={selected ? `Mapa para ubicar ${selected.name}` : 'Mapa de Neiva'}
          />

          {selected ? (
            <Card className="grid gap-4">
              <div>
                <h2 className="font-semibold">{selected.name}</h2>
                <p className="text-sm text-muted">
                  {KINDS[selected.kind].label}
                  {selected.reference && ` · ${selected.reference}`} ·{' '}
                  {selected.position ? 'marcado en el mapa' : 'sin marcar'}
                </p>
              </div>
              <AnswerButtons
                legend="¿Se identifican las calles a nivel de calle (nombres y trazado)?"
                value={selected.streets}
                onChange={(streets) => update(selected.id, { streets })}
              />
              <AnswerButtons
                legend="¿Pudiste ubicar el lugar correctamente a mano?"
                value={selected.located}
                onChange={(located) => update(selected.id, { located })}
              />
              <TextArea
                label="Notas"
                hint="Por ejemplo: calle sin nombre, barrio sin etiqueta, tardé en encontrarlo."
                value={selected.notes}
                onChange={(e) => update(selected.id, { notes: e.target.value })}
                maxLength={300}
                rows={2}
              />
              <div>
                <Button variant="ghost" onClick={() => remove(selected.id)}>
                  Quitar este lugar
                </Button>
              </div>
            </Card>
          ) : (
            <p className="text-sm text-muted">Añade o elige un lugar para evaluarlo.</p>
          )}
        </div>
      </div>

      <Card className="grid gap-3">
        <h2 className="font-semibold">Resultados para el informe</h2>
        <p className="text-sm text-muted">
          Tabla para pegar en <code>docs/pruebas/s1-07-mapbox-neiva.md</code>. No incluye
          coordenadas.
        </p>
        <TextArea label="Tabla en Markdown" value={markdown} readOnly rows={6} />
        <div>
          <Button variant="secondary" onClick={copy} disabled={points.length === 0}>
            {copied ? 'Copiada' : 'Copiar la tabla'}
          </Button>
        </div>
      </Card>
    </div>
  );
}
