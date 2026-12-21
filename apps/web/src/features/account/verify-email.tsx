'use client';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button';
import { api } from '@/lib/api';
import { EmailRequestForm } from './email-request-form';
import { useHashToken } from './use-hash-token';

export function VerifyEmail() {
  const token = useHashToken();
  const [result, setResult] = useState<'ok' | 'invalid' | null>(null);

  useEffect(() => {
    if (token)
      void api('auth/verify-email', { token }).then((r) => setResult(r.ok ? 'ok' : 'invalid'));
  }, [token]);

  const state = token === null ? 'none' : (result ?? 'checking');

  if (state === 'checking')
    return (
      <p className="text-muted" role="status">
        Comprobando el enlace…
      </p>
    );
  if (state === 'ok') {
    return (
      <>
        <Alert tone="success" title="Correo confirmado">
          Tu cuenta está activa.
        </Alert>
        <ButtonLink href="/ingresar" size="lg" block>
          Iniciar sesión
        </ButtonLink>
      </>
    );
  }
  return (
    <>
      {state === 'invalid' && (
        <Alert tone="error" title="El enlace no es válido o ya venció">
          Pide uno nuevo con tu correo.
        </Alert>
      )}
      <EmailRequestForm path="auth/resend-verification" submitLabel="Enviar enlace nuevo" />
    </>
  );
}
