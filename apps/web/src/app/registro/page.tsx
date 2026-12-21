import type { Metadata } from 'next';
import { AuthCard } from '@/features/account/auth-card';
import { RegisterForm } from '@/features/account/register-form';

export const metadata: Metadata = { title: 'Crear cuenta' };

export default function RegisterPage() {
  return (
    <AuthCard
      title="Crear cuenta"
      intro="Para pedir cotizaciones o publicar tu negocio. Buscar y contactar no requiere cuenta."
    >
      <RegisterForm />
    </AuthCard>
  );
}
