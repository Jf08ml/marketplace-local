'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { LegalInfo } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useSave } from '@/lib/use-save';
import {
  LEGAL_FIELD_ERRORS,
  LegalInfoFields,
  readLegalInfo,
  type CityOptions,
} from './legal-info-fields';

/** Corrige los datos o, sin `initial`, los confirma por primera vez y acepta la organización. */
export function LegalInfoForm({
  orgId,
  organizationName,
  company,
  initial,
  ...cities
}: CityOptions & {
  orgId: string;
  organizationName: string;
  company: boolean;
  initial?: LegalInfo;
}) {
  const router = useRouter();
  const { busy, message, save, rejected } = useSave();
  const [documentType, setDocumentType] = useState<LegalInfo['documentType']>(
    initial?.documentType ?? (company ? 'NIT' : 'CC'),
  );
  const [accepted, setAccepted] = useState(initial !== undefined);
  const [reminder, setReminder] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReminder(!accepted);
    if (!accepted) return;
    void save(
      api(
        `v1/orgs/${orgId}/legal-info`,
        readLegalInfo(new FormData(event.currentTarget), documentType),
        'PUT',
      ),
      () => {
        router.push(initial ? `/panel/${orgId}/datos` : `/panel/${orgId}`);
        router.refresh();
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate className="grid max-w-xl gap-5">
      <LegalInfoFields
        {...cities}
        company={company}
        initial={initial}
        documentType={documentType}
        onDocumentType={setDocumentType}
        error={(field) => (rejected(field) ? LEGAL_FIELD_ERRORS[field] : undefined)}
      />
      {!initial && (
        <Checkbox
          checked={accepted}
          onChange={(event) => setAccepted(event.target.checked)}
          error={
            reminder && !accepted
              ? 'Debes confirmarlo para administrar la organización.'
              : undefined
          }
          label={
            <>
              Represento a {organizationName}, revisé lo que se cargó y acepto los{' '}
              <Link href="/legal/terminos" className="font-semibold underline">
                términos de uso
              </Link>
              .
            </>
          }
        />
      )}
      {message && <Alert tone="error">{message}</Alert>}
      <div>
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Guardando…' : initial ? 'Guardar cambios' : 'Confirmar y aceptar'}
        </Button>
      </div>
    </form>
  );
}
