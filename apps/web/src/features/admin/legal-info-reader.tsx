'use client';
import { useState, type FormEvent } from 'react';
import type { LegalInfo } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TextField } from '@/components/ui/field';
import { LegalInfoList } from '@/features/panel/legal-info-list';
import { api } from '@/lib/api';
import { useSave } from '@/lib/use-save';

/** Cada consulta queda en la auditoría con su motivo (CA-10). */
export function LegalInfoReader({ orgId }: { orgId: string }) {
  const { busy, message, save, rejected } = useSave();
  const [legal, setLegal] = useState<LegalInfo | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get('reason') ?? '');
    void save(api<LegalInfo>(`v1/admin/organizations/${orgId}/legal-info`, { reason }), setLegal);
  }
  return (
    <Card className="grid gap-4">
      <h2 className="font-semibold">Datos legales</h2>
      {legal ? (
        <LegalInfoList legal={legal} />
      ) : (
        <form onSubmit={submit} noValidate className="grid gap-3">
          <TextField
            label="Motivo de la consulta"
            name="reason"
            maxLength={500}
            hint="Queda registrado quién los consultó y por qué."
            error={rejected('reason') ? 'Escribe al menos 10 caracteres.' : undefined}
          />
          {message && <Alert tone="error">{message}</Alert>}
          <div>
            <Button type="submit" variant="secondary" disabled={busy}>
              {busy ? 'Consultando…' : 'Ver datos legales'}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
