import type { Metadata } from 'next';
import { AuthCard } from '@/features/account/auth-card';
import { EmailRequestForm } from '@/features/account/email-request-form';

export const metadata: Metadata = { title: 'Recuperar contraseña' };

export default function ForgotPage() {
  return (
    <AuthCard
      title="Recuperar contraseña"
      intro="Te enviaremos un enlace para elegir una contraseña nueva. Vence en 1 hora."
    >
      <EmailRequestForm path="auth/password/forgot" submitLabel="Enviar enlace" />
    </AuthCard>
  );
}
