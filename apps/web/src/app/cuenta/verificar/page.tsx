import type { Metadata } from 'next';
import { AuthCard } from '@/features/account/auth-card';
import { VerifyEmail } from '@/features/account/verify-email';

export const metadata: Metadata = { title: 'Confirmar correo' };

export default function VerifyPage() {
  return (
    <AuthCard title="Confirmar correo">
      <VerifyEmail />
    </AuthCard>
  );
}
