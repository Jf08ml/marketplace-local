'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { Branch } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button, ButtonLink } from '@/components/ui/button';
import { Checkbox, SelectField, TextField } from '@/components/ui/field';
import { toInternationalPhone } from '@/features/panel/phone';
import { api } from '@/lib/api';
import { useSave } from '@/lib/use-save';
import { toOpeningHours, toWeek } from './hours';
import { HoursFields } from './hours-fields';
import { BRANCH_STATUS_LABELS } from './labels';
import type { Place } from './load-business';
import { toDraft, toLocation } from './location';
import { LocationFields } from './location-fields';

const PHONE_ERROR = 'Escribe un celular o fijo de 10 dígitos, o con el código del país.';

/** Crea la sucursal o, si recibe una, la edita. */
export function BranchForm({
  orgId,
  businessId,
  branch,
  isFirst,
  defaultVisibility,
  places,
}: {
  orgId: string;
  businessId: string;
  branch?: Branch;
  isFirst: boolean;
  defaultVisibility: 'PUBLIC' | 'HIDDEN';
  places: Place[];
}) {
  const router = useRouter();
  const { busy, message, save, rejected } = useSave();
  const [week, setWeek] = useState(() => toWeek(branch?.openingHours ?? null));
  const [location, setLocation] = useState(() =>
    toDraft(branch?.location, { visibility: defaultVisibility, cityId: places[0]?.id ?? '' }),
  );
  const back = `/panel/${orgId}/negocios/${businessId}`;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const phone = (field: string) => {
      const value = String(form.get(field) ?? '').trim();
      return value ? toInternationalPhone(value) : null;
    };
    const body = {
      name: String(form.get('name') ?? ''),
      phone: phone('phone'),
      whatsappPhone: phone('whatsappPhone'),
      openingHours: toOpeningHours(week),
      isPrimary: form.get('isPrimary') === 'on',
      status: String(form.get('status') ?? 'ACTIVE'),
      location: toLocation(location),
    };
    const path = `v1/orgs/${orgId}/businesses/${businessId}/branches`;
    void save(branch ? api(`${path}/${branch.id}`, body, 'PUT') : api(path, body), () =>
      router.push(back),
    );
  }

  return (
    <form onSubmit={submit} noValidate className="grid max-w-2xl gap-6">
      <TextField
        label="Nombre de la sucursal"
        name="name"
        required
        defaultValue={branch?.name ?? (isFirst ? 'Sede principal' : '')}
        error={rejected('name') ? 'Escribe un nombre de entre 2 y 120 caracteres.' : undefined}
      />
      <section className="grid gap-4">
        <h2 className="font-semibold">Ubicación</h2>
        <LocationFields
          draft={location}
          onChange={setLocation}
          options={['PUBLIC', 'APPROXIMATE', 'HIDDEN']}
          places={places}
          rejected={(field) => rejected(`location.${field}`)}
        />
      </section>
      <HoursFields week={week} onChange={setWeek} rejected={rejected} />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Teléfono (opcional)"
          name="phone"
          type="tel"
          autoComplete="off"
          defaultValue={branch?.phone ?? ''}
          hint="Solo si es distinto al del negocio."
          error={rejected('phone') ? PHONE_ERROR : undefined}
        />
        <TextField
          label="WhatsApp (opcional)"
          name="whatsappPhone"
          type="tel"
          autoComplete="off"
          defaultValue={branch?.whatsappPhone ?? ''}
          hint="Solo si es distinto al del negocio."
          error={rejected('whatsappPhone') ? PHONE_ERROR : undefined}
        />
      </div>
      {branch && (
        <SelectField
          label="Estado"
          name="status"
          defaultValue={branch.status}
          hint="Una sucursal inactiva deja de verse en el marketplace."
        >
          {Object.entries(BRANCH_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
      )}
      {!isFirst && !branch?.isPrimary && (
        <Checkbox name="isPrimary" label="Usar como sucursal principal" />
      )}
      {branch?.isPrimary && (
        <p className="text-sm text-muted">
          Es la sucursal principal. Para cambiarla, marca otra como principal.
        </p>
      )}
      {message && <Alert tone="error">{message}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Guardando…' : branch ? 'Guardar cambios' : 'Crear sucursal'}
        </Button>
        <ButtonLink href={back} size="lg" variant="ghost">
          Cancelar
        </ButtonLink>
      </div>
    </form>
  );
}
