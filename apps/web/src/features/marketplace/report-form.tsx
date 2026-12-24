'use client';
import { useState, type FormEvent } from 'react';
import type { CreateReportInput } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField, TextArea } from '@/components/ui/field';
import { api } from '@/lib/api';
import { useSave } from '@/lib/use-save';
import { REPORT_REASON_LABELS } from './report-reasons';

export function ReportForm({ type, slug }: Pick<CreateReportInput, 'type' | 'slug'>) {
  const { busy, message, save, rejected } = useSave();
  const [sent, setSent] = useState(false);
  const [reason, setReason] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const details = String(new FormData(event.currentTarget).get('details')).trim() || null;
    void save(api('v1/reports', { type, slug, reason, details }), () => setSent(true));
  }
  if (sent) {
    return (
      <Alert tone="success" title="Recibimos tu reporte">
        Lo revisaremos. El negocio no sabrá quién lo envió.
      </Alert>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <SelectField
        label="¿Qué pasa?"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        error={rejected('reason') ? 'Elige un motivo.' : undefined}
      >
        <option value="">Elige un motivo</option>
        {Object.entries(REPORT_REASON_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <TextArea
        label={reason === 'OTHER' ? 'Detalles' : 'Detalles (opcional)'}
        name="details"
        maxLength={1000}
        hint="Cuéntanos qué viste. No escribas datos personales tuyos ni de otras personas."
        error={rejected('details') ? 'Explícalo con al menos 10 caracteres.' : undefined}
      />
      {message && <Alert tone="error">{message}</Alert>}
      <div>
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Enviando…' : 'Enviar reporte'}
        </Button>
      </div>
    </form>
  );
}
