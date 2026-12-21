import type { Metadata } from 'next';
import { AuthCard } from '@/features/account/auth-card';
import { LoginForm } from '@/features/account/login-form';

export const metadata: Metadata = { title: 'Iniciar sesión' };

export default function LoginPage() {
  return (
    <AuthCard title="Iniciar sesión">
      <LoginForm />
    </AuthCard>
  );
}
