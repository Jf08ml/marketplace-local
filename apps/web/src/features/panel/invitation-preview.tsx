'use client';
import { useEffect, useState } from 'react';
import type { InvitationPreview } from '@marketplace/contracts';
import { SessionActions } from '@/features/account/session-actions';
import { useHashToken } from '@/features/account/use-hash-token';
import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button';
import { api, problemMessage, type ApiResult } from '@/lib/api';
import { AcceptInvitation } from './received-invitations';
import { ROLE_LABELS } from './labels';

/** Muestra la invitación del enlace. Aceptarla exige la cuenta de ese correo. */
export function InvitationPreviewCard({ ownEmail }: { ownEmail: string | null }) {
  const token = useHashToken();
  const [result, setResult] = useState<ApiResult<InvitationPreview> | null>(null);

  useEffect(() => {
    if (token) void api<InvitationPreview>('v1/invitations/preview', { token }).then(setResult);
  }, [token]);

  if (token === null) {
    return (
      <Alert tone="error" title="Falta el enlace">
        Abre el enlace completo que recibiste por correo.
      </Alert>
    );
  }
  if (!result) {
    return (
      <p className="text-muted" role="status">
        Comprobando la invitación…
      </p>
    );
  }
  if (!result.ok) return <Alert tone="error">{problemMessage(result.problem)}</Alert>;

  const { id, organizationName, role, email } = result.data;
  return (
    <>
      <p className="break-words">
        Te invitaron a unirte a <strong>{organizationName}</strong> con el rol de{' '}
        <strong>{ROLE_LABELS[role].toLowerCase()}</strong>.
      </p>
      {ownEmail === email && <AcceptInvitation id={id} />}
      {ownEmail === null && (
        <>
          <p className="text-sm text-muted">
            Entra o crea tu cuenta con <strong className="break-all">{email}</strong>. La invitación
            te esperará en «Mi cuenta».
          </p>
          <ButtonLink href="/ingresar" size="lg" block>
            Iniciar sesión
          </ButtonLink>
          <ButtonLink href="/registro" size="lg" variant="secondary" block>
            Crear cuenta
          </ButtonLink>
        </>
      )}
      {ownEmail !== null && ownEmail !== email && (
        <>
          <Alert tone="warning" title="Es para otro correo">
            La invitación es para <span className="break-all">{email}</span> y tu sesión es de{' '}
            <span className="break-all">{ownEmail}</span>. Cierra la sesión y entra con el correo
            invitado.
          </Alert>
          <SessionActions />
        </>
      )}
    </>
  );
}
