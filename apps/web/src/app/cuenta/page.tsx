import type { Metadata } from 'next';
import type { ReceivedInvitation } from '@marketplace/contracts';
import { redirect } from 'next/navigation';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SessionActions } from '@/features/account/session-actions';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { ReceivedInvitations } from '@/features/panel/received-invitations';
import { serverGet } from '@/lib/server-api';
import { getSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Mi cuenta' };

export default async function AccountPage() {
  const session = await getSession();
  if (session.status === 'unavailable') return <ServiceUnavailable />;
  if (session.status === 'signed-out') redirect('/ingresar');
  const { me } = session;
  // Si falla, la cuenta se muestra igual; las invitaciones también están en el panel.
  const received = await serverGet<{ items: ReceivedInvitation[] }>('v1/invitations');
  return (
    <div className="mx-auto grid max-w-2xl gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold">Hola, {me.fullName ?? 'bienvenido'}</h1>
      {received.status === 'ok' && <ReceivedInvitations items={received.data.items} />}
      <Card className="grid gap-1">
        <h2 className="font-semibold">Datos de acceso</h2>
        <p className="text-muted">{me.email}</p>
      </Card>
      <Card className="grid gap-3">
        <h2 className="font-semibold">Panel comercial</h2>
        <p className="text-sm text-muted">Para quienes venden productos u ofrecen servicios.</p>
        <div>
          <ButtonLink href="/panel" variant="secondary">
            Ir al panel
          </ButtonLink>
        </div>
      </Card>
      {me.platformAdmin && (
        <Card className="grid gap-3">
          <h2 className="font-semibold">Administración de la plataforma</h2>
          <p className="text-sm text-muted">
            {me.twoFactor.verified
              ? 'Segundo factor comprobado en esta sesión.'
              : 'Requiere el segundo factor.'}
          </p>
          <div>
            {me.twoFactor.verified ? (
              <ButtonLink href="/admin" variant="secondary">
                Ir a la administración
              </ButtonLink>
            ) : (
              <ButtonLink href="/admin/segundo-factor" variant="secondary">
                {me.twoFactor.enabled ? 'Comprobar segundo factor' : 'Configurar segundo factor'}
              </ButtonLink>
            )}
          </div>
        </Card>
      )}
      <Card className="grid gap-4">
        <h2 className="font-semibold">Sesiones</h2>
        <SessionActions />
      </Card>
    </div>
  );
}
