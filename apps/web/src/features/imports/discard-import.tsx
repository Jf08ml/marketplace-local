'use client';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';

export function DiscardImport({ orgId, importId }: { orgId: string; importId: string }) {
  const { run, busy, message } = useAction();
  return (
    <div className="grid gap-2">
      <div>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void run(api(`v1/orgs/${orgId}/imports/${importId}/cancel`, {}))}
        >
          {busy ? 'Descartando…' : 'Descartar'}
        </Button>
      </div>
      {message && <Alert tone="error">{message}</Alert>}
    </div>
  );
}
