'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { AdminOrganization } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SelectField, TextField } from '@/components/ui/field';
import { TYPE_LABELS } from '@/features/panel/labels';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';
import { useSave } from '@/lib/use-save';

/** Incorporación asistida: la persona autorizada confirma después los datos legales. */
export function CreateAssistedOrganization() {
  const router = useRouter();
  const { busy, message, save, rejected } = useSave();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void save(
      api<AdminOrganization>('v1/admin/organizations', {
        name: form.get('name'),
        type: form.get('type'),
      }),
      ({ id }) => router.push(`/admin/organizaciones/${id}`),
    );
  }
  return (
    <Card>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <div>
          <h2 className="font-semibold">Crear una organización asistida</h2>
          <p className="mt-1 text-sm text-muted">
            Solo para un comercio que te autorizó. Nada se publica hasta que su propietario acepte.
          </p>
        </div>
        <TextField
          label="Nombre"
          name="name"
          autoComplete="off"
          error={rejected('name') ? 'Escribe un nombre de entre 2 y 120 caracteres.' : undefined}
        />
        <SelectField label="Tipo" name="type">
          {Object.entries(TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        {message && <Alert tone="error">{message}</Alert>}
        <div>
          <Button type="submit" disabled={busy}>
            {busy ? 'Creando…' : 'Crear organización'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function InviteOwner({
  orgId,
  invitation,
}: {
  orgId: string;
  invitation: AdminOrganization['ownerInvitation'];
}) {
  const { run, message, fields, busy } = useAction();
  const [sent, setSent] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSent(false);
    const email = new FormData(event.currentTarget).get('email');
    void run(api(`v1/admin/organizations/${orgId}/owner-invitation`, { email }), () =>
      setSent(true),
    );
  }
  return (
    <Card>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <h2 className="font-semibold">Invitar al propietario</h2>
        {invitation && (
          <p className="text-sm text-muted">
            {invitation.expired ? 'Venció la invitación a ' : 'Invitación enviada a '}
            <strong className="break-all">{invitation.email}</strong>. Si envías otra, ese enlace
            deja de servir.
          </p>
        )}
        <TextField
          label="Correo del propietario"
          name="email"
          type="email"
          autoComplete="off"
          defaultValue={invitation?.email}
          hint="Tendrá 7 días para aceptarla."
          error={fields.includes('email') ? 'Escribe un correo válido.' : undefined}
        />
        {message && <Alert tone="error">{message}</Alert>}
        {sent && <Alert tone="success">Invitación enviada.</Alert>}
        <div>
          <Button type="submit" disabled={busy}>
            {busy ? 'Enviando…' : invitation ? 'Enviar otra invitación' : 'Enviar invitación'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function ListingLimit({ orgId, current }: { orgId: string; current: number }) {
  const { run, message, fields, busy } = useAction();
  const [saved, setSaved] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    const form = new FormData(event.currentTarget);
    const limit = String(form.get('listingLimit') ?? '').trim();
    void run(
      api(
        `v1/admin/organizations/${orgId}/listing-limit`,
        // Vacío no es cero.
        { listingLimit: limit ? Number(limit) : null, reason: form.get('reason') },
        'PUT',
      ),
      () => setSaved(true),
    );
  }
  return (
    <Card>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <h2 className="font-semibold">Límite de publicaciones</h2>
        <TextField
          label="Límite"
          name="listingLimit"
          type="number"
          min={0}
          max={10000}
          inputMode="numeric"
          defaultValue={current}
          hint="Bajarlo no retira lo que ya está publicado."
          error={
            fields.includes('listingLimit') ? 'Escribe un número entre 0 y 10.000.' : undefined
          }
        />
        <TextField
          label="Motivo"
          name="reason"
          maxLength={500}
          error={fields.includes('reason') ? 'Escribe al menos 10 caracteres.' : undefined}
        />
        {message && <Alert tone="error">{message}</Alert>}
        {saved && <Alert tone="success">Límite guardado.</Alert>}
        <div>
          <Button type="submit" variant="secondary" disabled={busy}>
            {busy ? 'Guardando…' : 'Cambiar límite'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
