'use client';
import { useState } from 'react';
import type { BusinessLocation } from '@marketplace/contracts';
import { LocationPicker, NEIVA_VIEW } from '@/components/map';
import { Button } from '@/components/ui/button';
import { SelectField, TextField } from '@/components/ui/field';
import type { Place } from './load-business';
import type { LocationDraft } from './location';
import { VISIBILITY } from './labels';

export function LocationFields({
  draft,
  onChange,
  options,
  places,
  rejected,
}: {
  draft: LocationDraft;
  onChange: (draft: LocationDraft) => void;
  options: BusinessLocation['visibility'][];
  places: Place[];
  rejected: (field: 'neighborhoodId' | 'address' | 'addressNotes' | 'position') => boolean;
}) {
  // El mapa se carga solo al pedirlo: ahorra datos y cada carga cuenta en la tarifa.
  const [mapOpen, setMapOpen] = useState(false);
  const [view] = useState(() =>
    draft.position ? { center: draft.position, zoom: 17 } : NEIVA_VIEW,
  );
  const set = (change: Partial<LocationDraft>) => onChange({ ...draft, ...change });
  const isPublic = draft.visibility === 'PUBLIC';
  const place = places.find((item) => item.id === draft.cityId);

  return (
    <div className="grid gap-5">
      <fieldset className="grid gap-2">
        <legend className="text-sm font-semibold">¿Qué verá la gente?</legend>
        <div className="mt-2 grid gap-2">
          {options.map((value) => (
            <label
              key={value}
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-4 has-checked:border-brand-700 has-checked:bg-brand-50"
            >
              <input
                type="radio"
                name="visibility"
                className="mt-0.5 size-5 shrink-0 accent-brand-700"
                checked={draft.visibility === value}
                onChange={() => set({ visibility: value })}
              />
              <span>
                <span className="font-semibold">{VISIBILITY[value].label}</span>
                <span className="block text-sm text-muted">{VISIBILITY[value].effect}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {places.length > 1 ? (
        <SelectField
          label="Ciudad"
          value={draft.cityId}
          onChange={(event) => set({ cityId: event.target.value, neighborhoodId: '' })}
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
      {draft.visibility !== 'HIDDEN' && (
        <SelectField
          label={isPublic ? 'Barrio (opcional)' : 'Barrio'}
          value={draft.neighborhoodId}
          onChange={(event) => set({ neighborhoodId: event.target.value })}
          error={rejected('neighborhoodId') ? 'Elige el barrio.' : undefined}
        >
          <option value="">{isPublic ? 'Sin indicar' : 'Elige uno'}</option>
          {place?.neighborhoods.map((item) => (
            <option key={item.id} value={item.id}>
              {item.zone ? `${item.name} (${item.zone})` : item.name}
            </option>
          ))}
        </SelectField>
      )}
      {isPublic && (
        <>
          <TextField
            label="Dirección"
            autoComplete="off"
            value={draft.address}
            onChange={(event) => set({ address: event.target.value })}
            error={
              rejected('address') ? 'Escribe la dirección, con 5 caracteres o más.' : undefined
            }
          />
          <TextField
            label="Indicaciones para llegar (opcional)"
            autoComplete="off"
            maxLength={200}
            value={draft.addressNotes}
            onChange={(event) => set({ addressNotes: event.target.value })}
            hint="Por ejemplo, «local 2, frente al parque»."
            error={rejected('addressNotes') ? 'Máximo 200 caracteres.' : undefined}
          />
          <div className="grid gap-2">
            <p className="text-sm font-semibold">Punto en el mapa</p>
            <p role="status" className="text-sm text-muted">
              {draft.position ? 'Punto marcado.' : 'Todavía no has marcado el punto.'}
            </p>
            {rejected('position') && !draft.position && (
              <p className="text-sm font-medium text-danger-700">Marca el punto en el mapa.</p>
            )}
            {mapOpen ? (
              <LocationPicker
                view={view}
                value={draft.position}
                onChange={(position) => set({ position })}
                label="Mapa para marcar la ubicación"
              />
            ) : (
              <div>
                <Button variant="secondary" onClick={() => setMapOpen(true)}>
                  {draft.position ? 'Ver o cambiar el punto' : 'Marcar en el mapa'}
                </Button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
