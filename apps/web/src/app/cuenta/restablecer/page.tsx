import type { Metadata } from 'next';
import { AuthCard } from '@/features/account/auth-card';
import { ResetPasswordForm } from '@/features/account/reset-password-form';

export const metadata: Metadata = { title: 'Nueva contraseña' };

export default function ResetPage() {
  return (
    <AuthCard title="Elige una contraseña nueva">
      <ResetPasswordForm />
    </AuthCard>
  );
}
