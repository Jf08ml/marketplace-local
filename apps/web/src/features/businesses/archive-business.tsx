'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useSave } from '@/lib/use-save';

export function ArchiveBusiness({ orgId, businessId }: { orgId: string; businessId: string }) {
  const router = useRouter();
  const { busy, message, save } = useSave();
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <div>
        <Button variant="ghost" onClick={() => setConfirming(true)}>
          Archivar negocio
        </Button>
      </div>
    );
  }
  return (
    <div role="group" aria-label="Confirmar archivo" className="grid gap-3">
      <p className="text-sm">
        El negocio saldrá del panel y del marketplace.{' '}
        <strong>No podrás volver a activarlo ni editarlo.</strong>
      </p>
      {message && <Alert tone="error">{message}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="danger"
          disabled={busy}
          onClick={() =>
            void save(api(`v1/orgs/${orgId}/businesses/${businessId}/archive`, {}), () =>
              router.push(`/panel/${orgId}/negocios`),
            )
          }
        >
          {busy ? 'Archivando…' : 'Sí, archivar'}
        </Button>
        <Button variant="secondary" autoFocus disabled={busy} onClick={() => setConfirming(false)}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
