'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { Business, Category } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button, ButtonLink } from '@/components/ui/button';
import { Checkbox, SelectField, TextArea, TextField } from '@/components/ui/field';
import { toInternationalPhone } from '@/features/panel/phone';
import { api } from '@/lib/api';
import { useSave } from '@/lib/use-save';

const PHONE_ERROR = 'Escribe un celular o fijo de 10 dígitos, o con el código del país.';

/** Crea el negocio o, si recibe uno, lo edita. */
export function BusinessForm({
  orgId,
  business,
  categories,
}: {
  orgId: string;
  business?: Business;
  categories: Category[];
}) {
  const router = useRouter();
  const { busy, message, save, rejected } = useSave();
  const [primary, setPrimary] = useState(business?.primaryCategoryId ?? '');
  const base = `/panel/${orgId}/negocios`;
  const groups = categories
    .filter((category) => !category.parentId)
    .map((parent) => ({
      ...parent,
      options: [parent, ...categories.filter((category) => category.parentId === parent.id)],
    }));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (field: string) => String(form.get(field) ?? '').trim() || null;
    const phone = (field: string) => {
      const value = text(field);
      return value && toInternationalPhone(value);
    };
    const path = `v1/orgs/${orgId}/businesses`;
    const body = {
      name: text('name') ?? '',
      description: text('description'),
      whatsappPhone: phone('whatsappPhone'),
      publicPhone: phone('publicPhone'),
      primaryCategoryId: primary,
      otherCategoryIds: form.getAll('otherCategoryIds'),
    };
    void save(
      business ? api<Business>(`${path}/${business.id}`, body, 'PUT') : api<Business>(path, body),
      ({ id }) => router.push(`${base}/${id}`),
    );
  }

  return (
    <form onSubmit={submit} noValidate className="grid max-w-xl gap-5">
      <TextField
        label="Nombre del negocio"
        name="name"
        required
        defaultValue={business?.name}
        hint="El que conocen tus clientes."
        error={rejected('name') ? 'Escribe un nombre de entre 2 y 120 caracteres.' : undefined}
      />
      <SelectField
        label="Categoría principal"
        value={primary}
        onChange={(event) => setPrimary(event.target.value)}
        error={rejected('primaryCategoryId') ? 'Elige una categoría.' : undefined}
      >
        <option value="" disabled>
          Elige una
        </option>
        {groups.map((group) => (
          <optgroup key={group.id} label={group.name}>
            {group.options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.id === group.id ? `${option.name} (en general)` : option.name}
              </option>
            ))}
          </optgroup>
        ))}
      </SelectField>
      <fieldset className="grid gap-3">
        <legend className="text-sm font-semibold">Otras categorías (opcional)</legend>
        {rejected('otherCategoryIds') && (
          <p className="text-sm font-medium text-danger-700">Elige máximo 9.</p>
        )}
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          {groups.map((group) => (
            <div key={group.id} className="grid content-start gap-3">
              {group.options
                .filter((option) => option.id !== primary)
                .map((option) => (
                  <Checkbox
                    key={option.id}
                    name="otherCategoryIds"
                    value={option.id}
                    defaultChecked={business?.otherCategoryIds.includes(option.id)}
                    label={option.name}
                  />
                ))}
            </div>
          ))}
        </div>
      </fieldset>
      <TextField
        label="WhatsApp"
        name="whatsappPhone"
        type="tel"
        autoComplete="tel"
        defaultValue={business?.whatsappPhone ?? ''}
        hint="Público. Es necesario para publicar; puedes agregarlo después."
        error={rejected('whatsappPhone') ? PHONE_ERROR : undefined}
      />
      <TextField
        label="Otro teléfono (opcional)"
        name="publicPhone"
        type="tel"
        autoComplete="off"
        defaultValue={business?.publicPhone ?? ''}
        hint="También es público."
        error={rejected('publicPhone') ? PHONE_ERROR : undefined}
      />
      <TextArea
        label="Descripción (opcional)"
        name="description"
        maxLength={2000}
        defaultValue={business?.description ?? ''}
        hint="Es pública. No escribas aquí direcciones que quieras mantener privadas."
        error={rejected('description') ? 'Máximo 2.000 caracteres.' : undefined}
      />
      {message && <Alert tone="error">{message}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Guardando…' : business ? 'Guardar cambios' : 'Crear negocio'}
        </Button>
        <ButtonLink href={business ? `${base}/${business.id}` : base} size="lg" variant="ghost">
          Cancelar
        </ButtonLink>
      </div>
    </form>
  );
}
