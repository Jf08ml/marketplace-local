'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { Listing } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api, problemMessage } from '@/lib/api';

const ARCHIVABLE = ['DRAFT', 'PUBLISHED', 'PAUSED', 'REJECTED'];

function useAction(orgId: string, listingId: string) {
  const router = useRouter();
  const [sending, setSending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [refreshing, startTransition] = useTransition();

  async function run(action: string, done?: () => void) {
    setSending(action);
    setMessage(null);
    const result = await api<Listing>(`v1/orgs/${orgId}/listings/${listingId}/${action}`, {});
    setSending(null);
    if (!result.ok) return setMessage(problemMessage(result.problem));
    done?.();
    startTransition(() => router.refresh());
  }
  return { run, sending, message, busy: sending !== null || refreshing };
}

/** Publicar, pausar y archivar. Solo para quien tiene `listings.publish`. */
export function ListingActions({
  orgId,
  listing: { id, status },
}: {
  orgId: string;
  listing: Pick<Listing, 'id' | 'status'>;
}) {
  const { run, sending, message, busy } = useAction(orgId, id);
  const [confirming, setConfirming] = useState(false);
  const archivable = ARCHIVABLE.includes(status);
  if (!archivable) return null;

  return (
    <div className="grid gap-3">
      {message && <Alert tone="error">{message}</Alert>}
      {confirming ? (
        <div role="group" aria-label="Confirmar archivo" className="grid gap-3">
          <p className="text-sm">
            La publicación dejará de verse.{' '}
            <strong>No podrás volver a publicarla ni editarla.</strong> Si es por un tiempo, es
            mejor pausarla.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => void run('archive', () => setConfirming(false))}
            >
              {sending ? 'Archivando…' : 'Sí, archivar'}
            </Button>
            <Button
              variant="secondary"
              autoFocus
              disabled={busy}
              onClick={() => setConfirming(false)}
            >
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          {(status === 'DRAFT' || status === 'PAUSED') && (
            <Button disabled={busy} onClick={() => void run('publish')}>
              {sending ? 'Publicando…' : status === 'PAUSED' ? 'Volver a publicar' : 'Publicar'}
            </Button>
          )}
          {status === 'PUBLISHED' && (
            <Button variant="secondary" disabled={busy} onClick={() => void run('pause')}>
              {sending ? 'Pausando…' : 'Pausar'}
            </Button>
          )}
          <Button variant="ghost" disabled={busy} onClick={() => setConfirming(true)}>
            Archivar
          </Button>
        </div>
      )}
    </div>
  );
}

/** Renueva la fecha sin tener que editar. */
export function ConfirmOffer({ orgId, listingId }: { orgId: string; listingId: string }) {
  const { run, sending, message, busy } = useAction(orgId, listingId);
  const [confirmed, setConfirmed] = useState(false);
  return (
    <div className="grid gap-3">
      {message && <Alert tone="error">{message}</Alert>}
      <div>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void run('confirm', () => setConfirmed(true))}
        >
          {sending ? 'Guardando…' : 'Sigue vigente'}
        </Button>
      </div>
      {/* Si ya se había confirmado hoy, la fecha no cambia: hace falta decirlo. */}
      <p role="status" className="text-sm text-muted empty:hidden">
        {confirmed && !busy && 'Listo: quedó con fecha de hoy.'}
      </p>
    </div>
  );
}
