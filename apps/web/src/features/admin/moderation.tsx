'use client';
import { useState, type FormEvent } from 'react';
import type { VerificationResult } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextArea } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';

const KINDS = {
  listings: 'la publicación',
  businesses: 'el negocio',
  organizations: 'la organización',
};

export const NotNotified = () => (
  <Alert tone="warning" title="Se guardó, pero no salió ningún correo">
    Avísale tú al propietario.
  </Alert>
);

/** Suspender lo visible o restaurar lo suspendido, siempre con motivo (RF-VER-03). */
export function Moderation({
  kind,
  id,
  name,
  suspended,
}: {
  kind: keyof typeof KINDS;
  id: string;
  /** Distingue los botones cuando hay varios en la página. */
  name: string;
  suspended: boolean;
}) {
  const { run, message, fields, busy } = useAction();
  const [open, setOpen] = useState(false);
  const [unnotified, setUnnotified] = useState(false);
  const verb = suspended ? 'Restaurar' : 'Suspender';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get('reason');
    void run(
      api<VerificationResult>(`v1/admin/${kind}/${id}/moderation`, {
        action: suspended ? 'RESTORE' : 'SUSPEND',
        reason,
      }),
      ({ notified }) => {
        setOpen(false);
        setUnnotified(!notified);
      },
    );
  }

  return (
    <div className="grid gap-3">
      {unnotified && <NotNotified />}
      {open ? (
        <form onSubmit={submit} noValidate className="grid gap-4">
          <TextArea
            label={`Motivo para ${verb.toLowerCase()} ${KINDS[kind]}`}
            name="reason"
            maxLength={500}
            hint={
              suspended
                ? 'Queda en el historial. Al propietario le avisamos que se restauró, sin este texto.'
                : 'El propietario lo recibirá por correo. No digas si hubo un reporte.'
            }
            error={fields.includes('reason') ? 'Escribe al menos 10 caracteres.' : undefined}
          />
          {message && <Alert tone="error">{message}</Alert>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant={suspended ? 'primary' : 'danger'} disabled={busy}>
              {busy ? 'Guardando…' : verb}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <div>
          <Button
            variant="secondary"
            disabled={busy}
            aria-label={`${verb} ${name}`}
            onClick={() => setOpen(true)}
          >
            {verb} {KINDS[kind]}
          </Button>
        </div>
      )}
    </div>
  );
}
