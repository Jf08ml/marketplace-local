'use client';
import { useRouter } from 'next/navigation';
import type { ReceivedInvitation } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { useSave } from '@/lib/use-save';
import { ROLE_LABELS } from './labels';

export function AcceptInvitation({ id, name }: { id: string; name?: string }) {
  const router = useRouter();
  const { busy, message, save } = useSave();
  return (
    <div className="grid gap-3">
      {message && <Alert tone="error">{message}</Alert>}
      <div>
        <Button
          disabled={busy}
          aria-label={name && `Aceptar la invitación de ${name}`}
          onClick={() =>
            void save(
              api<{ organizationId: string }>(`v1/invitations/${id}/accept`, {}),
              ({ organizationId }) => router.push(`/panel/${organizationId}`),
            )
          }
        >
          {busy ? 'Aceptando…' : 'Aceptar invitación'}
        </Button>
      </div>
    </div>
  );
}

/** Invitaciones al correo de la cuenta. No se muestra nada si no hay. */
export function ReceivedInvitations({ items }: { items: ReceivedInvitation[] }) {
  if (!items.length) return null;
  return (
    <section className="grid gap-3">
      <h2 className="font-semibold">Invitaciones</h2>
      <ul className="grid gap-3">
        {items.map(({ id, organizationName, role }) => (
          <li key={id}>
            <Card className="grid gap-3">
              <div>
                <p className="font-semibold break-words">{organizationName}</p>
                <p className="text-sm text-muted">Tu rol sería: {ROLE_LABELS[role]}</p>
              </div>
              <AcceptInvitation id={id} name={organizationName} />
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
