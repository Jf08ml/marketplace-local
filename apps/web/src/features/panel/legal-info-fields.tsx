'use client';
import { useState } from 'react';
import type { LegalInfo, SaveLegalInfoInput } from '@marketplace/contracts';
import { SelectField, TextField } from '@/components/ui/field';
import { DOCUMENT_LABELS } from './labels';
import { toInternationalPhone } from './phone';

export interface DepartmentCities {
  name: string;
  cities: { id: string; name: string }[];
}
export interface CityOptions {
  departments: DepartmentCities[];
  /** Ciudad propuesta si todavía no hay datos. */
  place: { department: string; cityId: string };
}

export const LEGAL_FIELD_ERRORS: Record<string, string> = {
  legalName: 'Escribe el nombre como aparece en el documento.',
  documentNumber: 'Escribe un número válido para el tipo de documento.',
  notificationAddress: 'Escribe una dirección de al menos 5 caracteres.',
  notificationCityId: 'Elige una ciudad de la lista.',
  phone: 'Escribe un celular o fijo de 10 dígitos, o con el código del país.',
};

/** Lee los campos de `LegalInfoFields` al enviar. */
export function readLegalInfo(
  form: FormData,
  documentType: LegalInfo['documentType'],
): SaveLegalInfoInput {
  const text = (field: string) => String(form.get(field) ?? '');
  return {
    legalName: text('legalName'),
    documentType,
    documentNumber: text('documentNumber'),
    notificationAddress: text('notificationAddress'),
    notificationCityId: text('notificationCityId'),
    phone: toInternationalPhone(text('phone')),
  };
}

export function LegalInfoFields({
  departments,
  place,
  company,
  initial,
  documentType,
  onDocumentType,
  error,
}: CityOptions & {
  company: boolean;
  initial?: LegalInfo;
  documentType: LegalInfo['documentType'];
  onDocumentType: (type: LegalInfo['documentType']) => void;
  error: (field: string) => string | undefined;
}) {
  const [department, setDepartment] = useState(place.department);
  const cities = departments.find((item) => item.name === department)?.cities ?? [];
  return (
    <>
      <TextField
        label={company ? 'Razón social o nombre del comerciante' : 'Nombre completo'}
        name="legalName"
        defaultValue={initial?.legalName}
        autoComplete={company ? 'off' : 'name'}
        required
        hint="Como aparece en el documento."
        error={error('legalName')}
      />
      <SelectField
        label="Tipo de documento"
        value={documentType}
        onChange={(event) => onDocumentType(event.target.value as LegalInfo['documentType'])}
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
        defaultValue={initial?.documentNumber}
        autoComplete="off"
        required
        hint={
          documentType === 'NIT'
            ? 'Si incluyes el dígito de verificación, sepáralo con un guion.'
            : undefined
        }
        error={error('documentNumber')}
      />
      <TextField
        label="Dirección de notificaciones"
        name="notificationAddress"
        defaultValue={initial?.notificationAddress}
        autoComplete="street-address"
        required
        error={error('notificationAddress')}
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
          defaultValue={department === place.department ? place.cityId : ''}
          error={error('notificationCityId')}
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
        defaultValue={initial?.phone}
        type="tel"
        autoComplete="tel"
        required
        hint="Por ejemplo, 300 000 0000."
        error={error('phone')}
      />
    </>
  );
}
