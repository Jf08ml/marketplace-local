'use client';

import type { FormEvent } from 'react';
import type { SearchTerm } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField, TextField } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';
import { CLASS_OPTIONS } from './search-term-labels';

export function ReviewTerm({ item }: { item: SearchTerm }) {
  const { run, message, fields, busy } = useAction();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(
      api('v1/admin/search-terms/review', {
        term: item.term,
        classification: form.get('classification'),
        notes: String(form.get('notes')).trim() || null,
      }),
    );
  }
  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={`Clasificar «${item.example}»`}
      className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
    >
      <SelectField
        label="Motivo"
        name="classification"
        defaultValue={item.classification ?? ''}
        error={fields.includes('classification') ? 'Elige un motivo.' : undefined}
      >
        <option value="" disabled>
          Elegir…
        </option>
        {CLASS_OPTIONS.map(([id, { label }]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Nota (opcional)"
        name="notes"
        maxLength={300}
        autoComplete="off"
        defaultValue={item.notes ?? ''}
      />
      <Button type="submit" variant="secondary" disabled={busy}>
        {busy ? 'Guardando…' : 'Guardar'}
      </Button>
      {message && (
        <div className="sm:col-span-3">
          <Alert tone="error">{message}</Alert>
        </div>
      )}
    </form>
  );
}
