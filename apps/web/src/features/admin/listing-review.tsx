'use client';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TextArea } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';

export function ListingReview({ id }: { id: string }) {
  const { run, message, fields, busy } = useAction();
  const [rejecting, setRejecting] = useState(false);
  const path = `v1/admin/listings/${id}/decision`;

  function reject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get('reason');
    void run(api(path, { decision: 'REJECT', reason }));
  }
  return (
    <Card className="grid gap-4">
      {message && <Alert tone="error">{message}</Alert>}
      {rejecting ? (
        <form onSubmit={reject} noValidate className="grid gap-4">
          <TextArea
            label="Motivo del rechazo"
            name="reason"
            maxLength={500}
            hint="El negocio lo verá en la publicación y podrá corregirla."
            error={fields.includes('reason') ? 'Escribe al menos 10 caracteres.' : undefined}
          />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="danger" disabled={busy}>
              {busy ? 'Rechazando…' : 'Rechazar'}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setRejecting(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button disabled={busy} onClick={() => void run(api(path, { decision: 'APPROVE' }))}>
            {busy ? 'Publicando…' : 'Aprobar y publicar'}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => setRejecting(true)}>
            Rechazar
          </Button>
        </div>
      )}
    </Card>
  );
}
