'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { LegalInfo, Organization, OrganizationSummary } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField, TextField } from '@/components/ui/field';
import { api, problemMessage } from '@/lib/api';
import { TYPE_LABELS } from './labels';
import {
  LEGAL_FIELD_ERRORS,
  LegalInfoFields,
  readLegalInfo,
  type CityOptions,
} from './legal-info-fields';

const NAME_ERROR = 'Escribe un nombre de entre 2 y 120 caracteres.';

export function CreateOrganizationForm({ departments, place }: CityOptions) {
  const router = useRouter();
  const [type, setType] = useState<OrganizationSummary['type']>('COMPANY');
  const [documentType, setDocumentType] = useState<LegalInfo['documentType']>('NIT');
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setMessage(null);
    setErrors([]);
    const result = await api<Organization>('v1/orgs', {
      name: String(form.get('name') ?? ''),
      type,
      legalInfo: readLegalInfo(form, documentType),
    });
    if (result.ok) {
      // Sigue ocupado hasta cambiar de página, para no crear dos con un doble clic.
      router.push(`/panel/${result.data.id}`);
      return;
    }
    setBusy(false);
    setErrors(result.problem.fields ?? []);
    setMessage(problemMessage(result.problem));
  }

  const error = (field: string) =>
    errors.includes(`legalInfo.${field}`) ? LEGAL_FIELD_ERRORS[field] : undefined;
  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <SelectField
        label="¿Quién vende u ofrece los servicios?"
        value={type}
        onChange={(event) => {
          const next = event.target.value as OrganizationSummary['type'];
          setType(next);
          setDocumentType(next === 'COMPANY' ? 'NIT' : 'CC');
        }}
      >
        {Object.entries(TYPE_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Nombre de la organización"
        name="name"
        autoComplete="organization"
        required
        hint="Con este nombre la verás en el panel. Los negocios que tenga se crean después."
        error={errors.includes('name') ? NAME_ERROR : undefined}
      />
      <fieldset className="grid gap-5 border-t border-line pt-5">
        <legend className="sr-only">Datos legales</legend>
        <h2 className="font-semibold">Datos legales</h2>
        <p className="-mt-3 text-sm text-muted">
          Identifican a quien vende, como pide el Estatuto del Consumidor. En el panel solo los ven
          los propietarios.
        </p>
        <LegalInfoFields
          departments={departments}
          place={place}
          company={type === 'COMPANY'}
          documentType={documentType}
          onDocumentType={setDocumentType}
          error={error}
        />
      </fieldset>
      {message && <Alert tone="error">{message}</Alert>}
      <Button type="submit" size="lg" block disabled={busy}>
        {busy ? 'Creando…' : 'Crear organización'}
      </Button>
    </form>
  );
}
