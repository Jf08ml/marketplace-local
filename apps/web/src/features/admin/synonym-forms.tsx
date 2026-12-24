'use client';
import type { FormEvent } from 'react';
import type { Synonym } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox, TextField } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';

const INVALID = 'Escribe entre 2 y 60 caracteres.';

export function AddSynonym() {
  const { run, message, fields, busy } = useAction();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    void run(
      api('v1/admin/synonyms', {
        term: form.get('term'),
        expansion: form.get('expansion'),
        twoWay: form.has('twoWay'),
      }),
      () => element.reset(),
    );
  }
  return (
    <Card>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <h2 className="font-semibold">Agregar un sinónimo</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Al buscar"
            name="term"
            maxLength={60}
            autoComplete="off"
            hint="Por ejemplo, «cuchilla». Hasta tres palabras."
            error={fields.includes('term') ? INVALID : undefined}
          />
          <TextField
            label="Encontrar también"
            name="expansion"
            maxLength={60}
            autoComplete="off"
            hint="Por ejemplo, «aspa»."
            error={fields.includes('expansion') ? INVALID : undefined}
          />
        </div>
        <Checkbox label="También al revés" name="twoWay" defaultChecked />
        {message && <Alert tone="error">{message}</Alert>}
        <div>
          <Button type="submit" disabled={busy}>
            {busy ? 'Agregando…' : 'Agregar'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function RemoveSynonym({ synonym: { id, term, expansion } }: { synonym: Synonym }) {
  const { run, message, busy } = useAction();
  return (
    <div className="grid gap-2">
      <Button
        variant="secondary"
        disabled={busy}
        aria-label={`Quitar ${term} y ${expansion}`}
        onClick={() => void run(api(`v1/admin/synonyms/${id}`, undefined, 'DELETE'))}
      >
        {busy ? 'Quitando…' : 'Quitar'}
      </Button>
      {message && <Alert tone="error">{message}</Alert>}
    </div>
  );
}
