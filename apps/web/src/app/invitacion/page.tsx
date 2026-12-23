import type { Metadata } from 'next';
import { AuthCard } from '@/features/account/auth-card';
import { InvitationPreviewCard } from '@/features/panel/invitation-preview';
import { getSession } from '@/lib/session';

export const metadata: Metadata = {
  title: 'Invitación',
  robots: { index: false },
};

export default async function InvitationPage() {
  const session = await getSession();
  return (
    <AuthCard title="Invitación a un equipo">
      {/* Si la API falla, la propia tarjeta lo dice al comprobar el enlace. */}
      <InvitationPreviewCard ownEmail={session.status === 'signed-in' ? session.me.email : null} />
    </AuthCard>
  );
}
