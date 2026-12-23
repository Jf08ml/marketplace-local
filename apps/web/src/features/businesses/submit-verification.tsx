'use client';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';

export function SubmitVerification({
  orgId,
  businessId,
  again,
}: {
  orgId: string;
  businessId: string;
  again: boolean;
}) {
  const { run, message, busy } = useAction();
  return (
    <div className="grid gap-3">
      {message && <Alert tone="error">{message}</Alert>}
      <div>
        <Button
          disabled={busy}
          onClick={() =>
            void run(api(`v1/orgs/${orgId}/businesses/${businessId}/verification`, {}))
          }
        >
          {busy ? 'Enviando…' : again ? 'Enviar de nuevo' : 'Enviar a verificación'}
        </Button>
      </div>
    </div>
  );
}
