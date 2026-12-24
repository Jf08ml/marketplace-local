'use client';
import { useState, type FormEvent } from 'react';
import type { Report, VerificationResult } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SelectField, TextArea } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';
import { NotNotified } from './moderation';

type Outcome = 'DISMISS' | 'LISTING' | 'BUSINESS';

/** Tomar el reporte y decidirlo (documento 05, F13). */
export function ReportReview({ report }: { report: Report }) {
  const { run, message, fields, busy } = useAction();
  const [outcome, setOutcome] = useState<Outcome>('DISMISS');
  const [unnotified, setUnnotified] = useState(false);
  const { id, status, listing, business } = report;
  const path = `v1/admin/reports/${id}`;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get('reason');
    const body =
      outcome === 'DISMISS'
        ? { decision: 'DISMISS', reason }
        : { decision: 'SUSPEND', target: outcome, reason };
    void run(api<VerificationResult>(`${path}/decision`, body), ({ notified }) =>
      setUnnotified(outcome !== 'DISMISS' && !notified),
    );
  }

  return (
    <>
      {unnotified && <NotNotified />}
      {message && status !== 'IN_REVIEW' && <Alert tone="error">{message}</Alert>}
      {status === 'OPEN' && (
        <div>
          <Button disabled={busy} onClick={() => void run(api(`${path}/take`, {}))}>
            {busy ? 'Tomando…' : 'Tomar el reporte'}
          </Button>
        </div>
      )}
      {status === 'IN_REVIEW' && (
        <Card>
          <form onSubmit={submit} noValidate className="grid gap-4">
            <h2 className="font-semibold">Decisión</h2>
            <SelectField
              label="Resultado"
              value={outcome}
              onChange={(event) => setOutcome(event.target.value as Outcome)}
              hint="Al suspender se cierran también los demás reportes de lo mismo."
            >
              <option value="DISMISS">Desestimar: no hay problema</option>
              {listing?.status === 'PUBLISHED' && (
                <option value="LISTING">Suspender la publicación</option>
              )}
              {business.status === 'ACTIVE' && (
                <option value="BUSINESS">Suspender todo el negocio</option>
              )}
            </SelectField>
            <TextArea
              label="Motivo"
              name="reason"
              maxLength={500}
              hint={
                outcome === 'DISMISS'
                  ? 'Queda en el registro. No se avisa a nadie.'
                  : 'El propietario lo recibirá por correo. No digas que hubo un reporte.'
              }
              error={fields.includes('reason') ? 'Escribe al menos 10 caracteres.' : undefined}
            />
            {message && <Alert tone="error">{message}</Alert>}
            <div>
              <Button
                type="submit"
                variant={outcome === 'DISMISS' ? 'primary' : 'danger'}
                disabled={busy}
              >
                {busy ? 'Guardando…' : 'Guardar decisión'}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </>
  );
}
