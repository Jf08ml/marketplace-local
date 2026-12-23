'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { LegalInfo, Organization, OrganizationSummary } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField, TextField } from '@/components/ui/field';
import { api, problemMessage } from '@/lib/api';
import { DOCUMENT_LABELS, TYPE_LABELS } from './labels';
import { toInternationalPhone } from './phone';

export interface DepartmentCities {
  name: string;
  cities: { id: string; name: string }[];
}

const FIELD_ERRORS: Record<string, string> = {
  name: 'Escribe un nombre de entre 2 y 120 caracteres.',
  'legalInfo.legalName': 'Escribe el nombre como aparece en el documento.',
  'legalInfo.documentNumber': 'Escribe un número válido para el tipo de documento.',
  'legalInfo.notificationAddress': 'Escribe una dirección de al menos 5 caracteres.',
  'legalInfo.notificationCityId': 'Elige una ciudad de la lista.',
  'legalInfo.phone': 'Escribe un celular o fijo de 10 dígitos, o con el código del país.',
};

export function CreateOrganizationForm({
  departments,
  defaultDepartment,
  defaultCityId,
}: {
  departments: DepartmentCities[];
  defaultDepartment: string;
  defaultCityId: string;
}) {
  const router = useRouter();
  const [type, setType] = useState<OrganizationSummary['type']>('COMPANY');
  const [documentType, setDocumentType] = useState<LegalInfo['documentType']>('NIT');
  const [department, setDepartment] = useState(defaultDepartment);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cities = departments.find((item) => item.name === department)?.cities ?? [];
  const company = type === 'COMPANY';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (field: string) => String(form.get(field) ?? '');
    setBusy(true);
    setMessage(null);
    setErrors([]);
    const result = await api<Organization>('v1/orgs', {
      name: text('name'),
      type,
      legalInfo: {
        legalName: text('legalName'),
        documentType,
        documentNumber: text('documentNumber'),
        notificationAddress: text('notificationAddress'),
        notificationCityId: text('notificationCityId'),
        phone: toInternationalPhone(text('phone')),
      },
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

  const error = (field: string) => (errors.includes(field) ? FIELD_ERRORS[field] : undefined);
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
        error={error('name')}
      />
      <fieldset className="grid gap-5 border-t border-line pt-5">
        <legend className="sr-only">Datos legales</legend>
        <h2 className="font-semibold">Datos legales</h2>
        <p className="-mt-3 text-sm text-muted">
          Identifican a quien vende, como pide el Estatuto del Consumidor. En el panel solo los ven
          los propietarios.
        </p>
        <TextField
          label={company ? 'Razón social o nombre del comerciante' : 'Nombre completo'}
          name="legalName"
          autoComplete={company ? 'off' : 'name'}
          required
          hint="Como aparece en el documento."
          error={error('legalInfo.legalName')}
        />
        <SelectField
          label="Tipo de documento"
          value={documentType}
          onChange={(event) => setDocumentType(event.target.value as LegalInfo['documentType'])}
        >
          {Object.entries(DOCUMENT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Número de documento"
          name="documentNumber"
          autoComplete="off"
          required
          hint={
            documentType === 'NIT'
              ? 'Si incluyes el dígito de verificación, sepáralo con un guion.'
              : undefined
          }
          error={error('legalInfo.documentNumber')}
        />
        <TextField
          label="Dirección de notificaciones"
          name="notificationAddress"
          autoComplete="street-address"
          required
          error={error('legalInfo.notificationAddress')}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            label="Departamento"
            value={department}
            onChange={(event) => setDepartment(event.target.value)}
          >
            {departments.map((item) => (
              <option key={item.name}>{item.name}</option>
            ))}
          </SelectField>
          <SelectField
            // Al cambiar de departamento se vuelve a elegir la ciudad.
            key={department}
            label="Ciudad o municipio"
            name="notificationCityId"
            defaultValue={department === defaultDepartment ? defaultCityId : ''}
            error={error('legalInfo.notificationCityId')}
          >
            <option value="" disabled>
              Elige una
            </option>
            {cities.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name}
              </option>
            ))}
          </SelectField>
        </div>
        <TextField
          label="Teléfono"
          name="phone"
          type="tel"
          autoComplete="tel"
          required
          hint="Por ejemplo, 300 000 0000."
          error={error('legalInfo.phone')}
        />
      </fieldset>
      {message && <Alert tone="error">{message}</Alert>}
      <Button type="submit" size="lg" block disabled={busy}>
        {busy ? 'Creando…' : 'Crear organización'}
      </Button>
    </form>
  );
}
