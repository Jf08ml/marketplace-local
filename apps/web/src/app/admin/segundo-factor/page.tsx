import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { AuthCard } from '@/features/account/auth-card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { TwoFactor } from '@/features/account/two-factor';
import { getSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Segundo factor' };

export default async function TwoFactorPage() {
  const session = await getSession();
  if (session.status === 'unavailable') return <ServiceUnavailable />;
  if (session.status === 'signed-out') redirect('/ingresar');
  const { me } = session;
  return (
    <AuthCard
      title="Segundo factor"
      intro="La administración de la plataforma exige un código de tu celular en cada sesión."
    >
      {me.platformAdmin ? (
        <TwoFactor enabled={me.twoFactor.enabled} />
      ) : (
        <Alert tone="info">Esta cuenta no administra la plataforma.</Alert>
      )}
    </AuthCard>
  );
}
