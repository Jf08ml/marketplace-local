'use client';
import { useRouter } from 'next/navigation';
import type { FormEvent } from 'react';
import type { Category, ServiceProfile, ServiceType } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button, ButtonLink } from '@/components/ui/button';
import { Checkbox, SelectField, TextArea, TextField } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useSave } from '@/lib/use-save';

export function ServiceProfileForm({
  orgId,
  businessId,
  profile,
  serviceTypes,
  categories,
}: {
  orgId: string;
  businessId: string;
  profile: ServiceProfile | null;
  serviceTypes: ServiceType[];
  categories: Category[];
}) {
  const router = useRouter();
  const { busy, message, save, rejected } = useSave();
  const back = `/panel/${orgId}/negocios/${businessId}`;
  const path = `v1/orgs/${orgId}/businesses/${businessId}/service-profile`;
  const done = () => router.push(back);
  // Las subcategorías se ordenan dentro de su categoría: así quedan juntas las del hogar.
  const groups = categories
    .filter((category) => !category.parentId)
    .flatMap((parent) => [
      parent,
      ...categories.filter((category) => category.parentId === parent.id),
    ])
    .map(({ id, name }) => ({
      id,
      name,
      types: serviceTypes.filter((type) => type.categoryId === id),
    }))
    .filter((group) => group.types.length > 0);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (field: string) => String(form.get(field) ?? '').trim() || null;
    const years = text('yearsExperience');
    const warranty = text('providesWarranty');
    const body = {
      headline: text('headline'),
      bio: text('bio'),
      // Un valor que no es número llega como nulo a JSON: se envía el texto para que se rechace.
      yearsExperience: years && /^\d+$/.test(years) ? Number(years) : years,
      acceptsRequests: form.get('acceptsRequests') === 'on',
      providesWarranty: warranty && warranty === 'yes',
      serviceTypeIds: form.getAll('serviceTypeIds'),
    };
    void save(api(path, body, 'PUT'), done);
  }

  return (
    <form onSubmit={submit} noValidate className="grid max-w-xl gap-6">
      <fieldset className="grid gap-3">
        <legend className="font-semibold">¿Qué servicios ofreces?</legend>
        {rejected('serviceTypeIds') && (
          <p className="text-sm font-medium text-danger-700">Elige entre 1 y 20 servicios.</p>
        )}
        <div className="mt-2 grid gap-5 sm:grid-cols-2">
          {groups.map((group) => (
            <div
              key={group.id}
              role="group"
              aria-labelledby={`group-${group.id}`}
              className="grid content-start gap-3"
            >
              <p id={`group-${group.id}`} className="text-sm font-semibold">
                {group.name}
              </p>
              {group.types.map((type) => (
                <Checkbox
                  key={type.id}
                  name="serviceTypeIds"
                  value={type.id}
                  defaultChecked={profile?.serviceTypeIds.includes(type.id)}
                  label={type.name}
                />
              ))}
            </div>
          ))}
        </div>
      </fieldset>
      <TextField
        label="Frase corta (opcional)"
        name="headline"
        maxLength={120}
        defaultValue={profile?.headline ?? ''}
        hint="Es pública. Por ejemplo, «Plomería a domicilio, también domingos»."
        error={rejected('headline') ? 'Escribe entre 5 y 120 caracteres.' : undefined}
      />
      <TextArea
        label="Sobre tu trabajo (opcional)"
        name="bio"
        maxLength={2000}
        defaultValue={profile?.bio ?? ''}
        hint="Es pública. No escribas aquí tu dirección."
        error={rejected('bio') ? 'Máximo 2.000 caracteres.' : undefined}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Años de experiencia (opcional)"
          name="yearsExperience"
          inputMode="numeric"
          autoComplete="off"
          defaultValue={profile?.yearsExperience ?? ''}
          hint="Se mostrará como dato declarado por ti."
          error={rejected('yearsExperience') ? 'Escribe un número entero de 0 a 80.' : undefined}
        />
        <SelectField
          label="¿Das garantía?"
          name="providesWarranty"
          defaultValue={
            profile?.providesWarranty == null ? '' : profile.providesWarranty ? 'yes' : 'no'
          }
        >
          <option value="">Sin informar</option>
          <option value="yes">Sí</option>
          <option value="no">No</option>
        </SelectField>
      </div>
      <Checkbox
        name="acceptsRequests"
        defaultChecked={profile?.acceptsRequests ?? true}
        label="Quiero recibir solicitudes de cotización cuando esa función esté disponible."
      />
      {message && <Alert tone="error">{message}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Guardando…' : 'Guardar'}
        </Button>
        {profile && (
          <Button
            size="lg"
            variant="secondary"
            disabled={busy}
            onClick={() => void save(api(path, undefined, 'DELETE'), done)}
          >
            Ya no ofrezco servicios
          </Button>
        )}
        <ButtonLink href={back} size="lg" variant="ghost">
          Cancelar
        </ButtonLink>
      </div>
    </form>
  );
}
