'use client';
import { useState, type FormEvent } from 'react';
import type {
  Business,
  Verification,
  VerificationDecision,
  VerificationResult,
} from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox, SelectField, TextArea } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';
import { CHECK_LABELS, METHOD_LABELS } from './labels';

type Decision = VerificationDecision['decision'];

/** Tomar la revisión y decidirla (documento 05, F4). */
export function VerificationReview({
  id,
  status,
  businessStatus,
}: {
  id: string;
  status: Verification['status'];
  businessStatus: Business['status'];
}) {
  const { run, message, fields, busy } = useAction();
  const [decision, setDecision] = useState<Decision>('APPROVE');
  const [unnotified, setUnnotified] = useState(false);
  const path = `v1/admin/verifications/${id}`;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body =
      decision === 'APPROVE'
        ? { decision, method: form.get('method'), checks: form.getAll('checks') }
        : { decision, message: form.get('message') };
    void run(api<VerificationResult>(`${path}/decision`, body), ({ notified }) =>
      setUnnotified(!notified),
    );
  }

  return (
    <>
      {unnotified && (
        <Alert tone="warning" title="La decisión se guardó, pero el correo no salió">
          Avísale tú al propietario. También la verá en su panel.
        </Alert>
      )}
      {message && status !== 'IN_REVIEW' && <Alert tone="error">{message}</Alert>}
      {status === 'SUBMITTED' && (
        <div>
          <Button disabled={busy} onClick={() => void run(api(`${path}/take`, {}))}>
            {busy ? 'Tomando…' : 'Tomar la revisión'}
          </Button>
        </div>
      )}
      {status === 'IN_REVIEW' && (
        <Card>
          <form onSubmit={submit} noValidate className="grid gap-4">
            <h2 className="font-semibold">Decisión</h2>
            <SelectField
              label="Resultado"
              value={decision}
              onChange={(event) => setDecision(event.target.value as Decision)}
              hint={
                businessStatus === 'ACTIVE'
                  ? 'El negocio está activo: si algo no coincide, pide información.'
                  : undefined
              }
            >
              <option value="APPROVE">Aprobar</option>
              <option value="REQUEST_INFO">Pedir información</option>
              {businessStatus !== 'ACTIVE' && <option value="REJECT">Rechazar</option>}
            </SelectField>
            {decision === 'APPROVE' ? (
              <>
                <SelectField label="Cómo lo comprobaste" name="method">
                  {Object.entries(METHOD_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </SelectField>
                <fieldset className="grid gap-3">
                  <legend className="mb-3 text-sm font-semibold">Qué comprobaste</legend>
                  {Object.entries(CHECK_LABELS).map(([value, label]) => (
                    <Checkbox key={value} name="checks" value={value} label={label} />
                  ))}
                </fieldset>
                {fields.includes('checks') && (
                  <p className="text-sm font-medium text-danger-700">
                    Para aprobar hay que comprobar al menos la identidad y el contacto.
                  </p>
                )}
                <p className="text-sm text-muted">
                  No guardes copias de documentos: basta con lo que marques aquí.
                </p>
              </>
            ) : (
              <TextArea
                label="Mensaje para el negocio"
                name="message"
                maxLength={500}
                hint="Lo recibirá por correo y lo verá en su panel."
                error={fields.includes('message') ? 'Escribe al menos 10 caracteres.' : undefined}
              />
            )}
            {message && <Alert tone="error">{message}</Alert>}
            <div>
              <Button
                type="submit"
                variant={decision === 'REJECT' ? 'danger' : 'primary'}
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
