'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { Coverage } from '@marketplace/contracts';
import { LocationPicker, NEIVA_VIEW } from '@/components/map';
import { Alert } from '@/components/ui/alert';
import { Button, ButtonLink } from '@/components/ui/button';
import { Checkbox, SelectField, TextField } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useSave } from '@/lib/use-save';
import { groupByZone, toCoverage, toCoverageDraft, type CoverageDraft } from './coverage';
import type { Place } from './load-business';

const OPTIONS: { type: Coverage['type']; label: string; effect: string }[] = [
  { type: 'CITY', label: 'Toda la ciudad', effect: 'Atiendes en cualquier barrio.' },
  { type: 'NEIGHBORHOOD', label: 'Algunos barrios', effect: 'La gente verá cuáles son.' },
  {
    type: 'RADIUS',
    label: 'Cerca de un punto',
    effect: 'La gente no verá el punto ni la distancia, solo la ciudad.',
  },
];

export function CoverageForm({
  orgId,
  businessId,
  coverage,
  places,
}: {
  orgId: string;
  businessId: string;
  coverage: Coverage | null;
  places: Place[];
}) {
  const router = useRouter();
  const { busy, message, save, rejected } = useSave();
  const [draft, setDraft] = useState(() => toCoverageDraft(coverage, places[0]?.id ?? ''));
  const set = (change: Partial<CoverageDraft>) => setDraft({ ...draft, ...change });
  const back = `/panel/${orgId}/negocios/${businessId}`;
  const path = `v1/orgs/${orgId}/businesses/${businessId}/coverage`;
  const done = () => router.push(back);
  const place = places.find((item) => item.id === draft.cityId);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(api(path, toCoverage(draft), 'PUT'), done);
  }

  return (
    <form onSubmit={submit} noValidate className="grid max-w-2xl gap-6">
      {places.length > 1 ? (
        <SelectField
          label="Ciudad"
          value={draft.cityId}
          onChange={(event) => set({ cityId: event.target.value, neighborhoodIds: [] })}
        >
          {places.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
      ) : (
        <p className="text-sm">
          <span className="font-semibold">Ciudad:</span> {place?.name}
        </p>
      )}
      <fieldset className="grid gap-2">
        <legend className="text-sm font-semibold">¿Hasta dónde vas?</legend>
        <div className="mt-2 grid gap-2">
          {OPTIONS.map(({ type, label, effect }) => (
            <label
              key={type}
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-4 has-checked:border-brand-700 has-checked:bg-brand-50"
            >
              <input
                type="radio"
                name="type"
                className="mt-0.5 size-5 shrink-0 accent-brand-700"
                checked={draft.type === type}
                onChange={() => set({ type })}
              />
              <span>
                <span className="font-semibold">{label}</span>
                <span className="block text-sm text-muted">{effect}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {draft.type === 'NEIGHBORHOOD' && place && (
        <NeighborhoodFields
          neighborhoods={place.neighborhoods}
          selected={draft.neighborhoodIds}
          onChange={(neighborhoodIds) => set({ neighborhoodIds })}
          error={rejected('neighborhoodIds') ? 'Elige al menos un barrio.' : undefined}
        />
      )}
      {draft.type === 'RADIUS' && (
        <RadiusFields
          draft={draft}
          onChange={set}
          centerError={rejected('center')}
          radiusError={rejected('radiusM')}
        />
      )}
      {message && <Alert tone="error">{message}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Guardando…' : 'Guardar'}
        </Button>
        {coverage && (
          <Button
            size="lg"
            variant="secondary"
            disabled={busy}
            onClick={() => void save(api(path, undefined, 'DELETE'), done)}
          >
            Ya no voy a domicilio
          </Button>
        )}
        <ButtonLink href={back} size="lg" variant="ghost">
          Cancelar
        </ButtonLink>
      </div>
    </form>
  );
}

function NeighborhoodFields({
  neighborhoods,
  selected,
  onChange,
  error,
}: {
  neighborhoods: Place['neighborhoods'];
  selected: string[];
  onChange: (ids: string[]) => void;
  error?: string;
}) {
  const [search, setSearch] = useState('');
  const chosen = new Set(selected);
  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(selected);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    onChange([...next]);
  };
  const zones = groupByZone(neighborhoods, search);

  return (
    <fieldset className="grid gap-3">
      <legend className="font-semibold">Barrios</legend>
      <p role="status" className="mt-1 text-sm text-muted">
        {selected.length === 1 ? '1 barrio elegido.' : `${selected.length} barrios elegidos.`}
      </p>
      {error && !selected.length && <p className="text-sm font-medium text-danger-700">{error}</p>}
      <TextField
        label="Buscar un barrio"
        type="search"
        autoComplete="off"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        // Enter en el buscador no debe guardar el formulario.
        onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
      />
      {zones.length === 0 && <p className="text-sm text-muted">Ningún barrio coincide.</p>}
      <div className="divide-y divide-line rounded-card border border-line bg-white empty:hidden">
        {zones.map(({ zone, items }) => {
          const ids = items.map((item) => item.id);
          const count = ids.filter((id) => chosen.has(id)).length;
          return (
            // La clave abre las comunas al buscar y las cierra al limpiar.
            <details key={`${zone}-${search !== ''}`} open={search !== ''} className="p-4">
              <summary className="cursor-pointer font-semibold">
                {zone}{' '}
                <span className="text-sm font-normal text-muted">
                  ({count} de {items.length})
                </span>
              </summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {!search && (
                  <Checkbox
                    className="sm:col-span-2"
                    label={<strong>Toda la {zone.toLowerCase()}</strong>}
                    checked={count === items.length}
                    onChange={(event) => toggle(ids, event.target.checked)}
                  />
                )}
                {items.map((item) => (
                  <Checkbox
                    key={item.id}
                    label={item.name}
                    checked={chosen.has(item.id)}
                    onChange={(event) => toggle([item.id], event.target.checked)}
                  />
                ))}
              </div>
            </details>
          );
        })}
      </div>
    </fieldset>
  );
}

function RadiusFields({
  draft,
  onChange,
  centerError,
  radiusError,
}: {
  draft: CoverageDraft;
  onChange: (change: Partial<CoverageDraft>) => void;
  centerError: boolean;
  radiusError: boolean;
}) {
  // El mapa se carga solo al pedirlo: ahorra datos y cada carga cuenta en la tarifa.
  const [mapOpen, setMapOpen] = useState(false);
  const [view] = useState(() => (draft.center ? { center: draft.center, zoom: 15 } : NEIVA_VIEW));
  return (
    <div className="grid gap-5">
      <TextField
        label="Distancia en kilómetros"
        inputMode="decimal"
        autoComplete="off"
        className="max-w-xs"
        value={draft.kilometers}
        onChange={(event) => onChange({ kilometers: event.target.value })}
        error={radiusError ? 'Escribe una distancia entre 0,5 y 50 km.' : undefined}
      />
      <div className="grid gap-2">
        <p className="text-sm font-semibold">Punto de partida</p>
        <p className="text-sm text-muted">
          Lo verá tu equipo, pero no el público. No tiene que ser tu casa: puedes marcar un parque o
          una esquina cercana.
        </p>
        <p role="status" className="text-sm text-muted">
          {draft.center ? 'Punto marcado.' : 'Todavía no has marcado el punto.'}
        </p>
        {centerError && !draft.center && (
          <p className="text-sm font-medium text-danger-700">Marca el punto en el mapa.</p>
        )}
        {mapOpen ? (
          <LocationPicker
            view={view}
            value={draft.center}
            onChange={(center) => onChange({ center })}
            label="Mapa para marcar el punto de partida"
          />
        ) : (
          <div>
            <Button variant="secondary" onClick={() => setMapOpen(true)}>
              {draft.center ? 'Ver o cambiar el punto' : 'Marcar en el mapa'}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
