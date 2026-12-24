import type { Metadata } from 'next';
import { AuthCard } from '@/features/account/auth-card';
import { LoginForm } from '@/features/account/login-form';
import { readReturn } from '@/features/marketplace/report-target';

export const metadata: Metadata = { title: 'Iniciar sesión' };

export default async function LoginPage({ searchParams }: PageProps<'/ingresar'>) {
  const next = readReturn((await searchParams).volver);
  return (
    <AuthCard title="Iniciar sesión">
      <LoginForm {...(next && { next })} />
    </AuthCard>
  );
}
