'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import type { Invitation, OrganizationRole } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { SelectField, TextField } from '@/components/ui/field';
import { api, problemMessage, type ApiResult } from '@/lib/api';
import { ROLE_HINTS, ROLE_LABELS } from './labels';

const date = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'long',
  timeZone: 'America/Bogota',
});

/** Invitar y seguir las invitaciones pendientes. Solo para quien administra el equipo. */
export function Invitations({
  orgId,
  items,
  isOwner,
}: {
  orgId: string;
  items: Invitation[];
  isOwner: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<OrganizationRole>('EMPLOYEE');
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [sending, setSending] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const busy = sending || refreshing;
  const path = `v1/orgs/${orgId}/invitations`;

  async function run(request: Promise<ApiResult<unknown>>, success: string) {
    setSending(true);
    setNotice(null);
    setInvalid(false);
    const result = await request;
    setSending(false);
    const badEmail = !result.ok && (result.problem.fields?.includes('email') ?? false);
    setInvalid(badEmail);
    if (result.ok) setNotice({ tone: 'success', text: success });
    else if (!badEmail) setNotice({ tone: 'error', text: problemMessage(result.problem) });
    // También tras un error: la invitación pudo guardarse sin que saliera el correo.
    startTransition(() => router.refresh());
    return result.ok;
  }

  const send = (to: string, as: OrganizationRole) =>
    run(api(path, { email: to, role: as }), `Enviamos la invitación a ${to}.`);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await send(email.trim(), role)) setEmail('');
  }

  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-bold">Invitar a alguien</h2>
      <Card>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <TextField
            label="Correo"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="off"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            hint="Tendrá que entrar con una cuenta de este mismo correo."
            error={invalid ? 'Escribe un correo válido.' : undefined}
          />
          <SelectField
            label="Rol de la persona invitada"
            value={role}
            hint={ROLE_HINTS[role]}
            onChange={(event) => setRole(event.target.value as OrganizationRole)}
          >
            {(['EMPLOYEE', 'ADMIN', 'OWNER'] as const)
              .filter((value) => isOwner || value !== 'OWNER')
              .map((value) => (
                <option key={value} value={value}>
                  {ROLE_LABELS[value]}
                </option>
              ))}
          </SelectField>
          <div>
            <Button type="submit" disabled={busy}>
              {sending ? 'Enviando…' : 'Enviar invitación'}
            </Button>
          </div>
        </form>
      </Card>
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {items.length > 0 && (
        <>
          <h3 className="mt-2 font-semibold">Invitaciones pendientes</h3>
          <ul className="grid gap-3">
            {items.map((item) => (
              <li key={item.id}>
                <Card className="grid gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold break-all">{item.email}</p>
                      <p className="text-sm text-muted">
                        {item.expired ? 'Venció' : 'Vence'} el{' '}
                        {date.format(new Date(item.expiresAt))}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {item.expired && <Badge tone="warning">Vencida</Badge>}
                      <Badge>{ROLE_LABELS[item.role]}</Badge>
                    </div>
                  </div>
                  {(isOwner || item.role !== 'OWNER') && (
                    <div className="flex flex-wrap gap-3">
                      <Button
                        variant="secondary"
                        disabled={busy}
                        aria-label={`Reenviar a ${item.email}`}
                        onClick={() => void send(item.email, item.role)}
                      >
                        Reenviar
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={busy}
                        aria-label={`Anular la invitación a ${item.email}`}
                        onClick={() =>
                          void run(
                            api(`${path}/${item.id}/revoke`, {}),
                            `Anulamos la invitación a ${item.email}.`,
                          )
                        }
                      >
                        Anular
                      </Button>
                    </div>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
