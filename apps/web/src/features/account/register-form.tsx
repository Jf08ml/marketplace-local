'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { PASSWORD_MIN_LENGTH } from '@marketplace/contracts/auth-rules';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox, TextField } from '@/components/ui/field';
import { api, problemMessage } from '@/lib/api';

const FIELD_ERRORS: Record<string, string> = {
  fullName: 'Escribe tu nombre (entre 2 y 120 caracteres).',
  email: 'Escribe un correo válido.',
  password: `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`,
  acceptTerms: 'Debes aceptar los términos para crear la cuenta.',
  acceptPrivacy: 'Debes autorizar el tratamiento de datos para crear la cuenta.',
};

export function RegisterForm() {
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      fullName: String(form.get('fullName') ?? ''),
      email: String(form.get('email') ?? ''),
      password: String(form.get('password') ?? ''),
      acceptTerms: form.get('acceptTerms') === 'on',
      acceptPrivacy: form.get('acceptPrivacy') === 'on',
    };
    setBusy(true);
    setMessage(null);
    const result = await api('auth/register', body);
    setBusy(false);
    if (result.ok) {
      setSentTo(body.email);
      return;
    }
    setErrors(result.problem.fields ?? []);
    setMessage(problemMessage(result.problem));
  }

  if (sentTo) {
    return (
      <Alert tone="success" title="Revisa tu correo">
        Si los datos son correctos, enviamos un enlace a <strong>{sentTo}</strong> para activar tu
        cuenta. Vence en 24 horas. Si no llega, revisa la carpeta de spam o{' '}
        <Link href="/cuenta/verificar" className="underline">
          pide otro enlace
        </Link>
        .
      </Alert>
    );
  }

  const error = (field: string) => (errors.includes(field) ? FIELD_ERRORS[field] : undefined);
  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      {message && <Alert tone="error">{message}</Alert>}
      <TextField
        label="Nombre completo"
        name="fullName"
        autoComplete="name"
        required
        error={error('fullName')}
      />
      <TextField
        label="Correo"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        error={error('email')}
      />
      <TextField
        label="Contraseña"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        hint={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres. Una frase fácil de recordar funciona bien.`}
        error={error('password')}
      />
      <Checkbox
        name="acceptTerms"
        error={error('acceptTerms')}
        label={
          <>
            Acepto los{' '}
            <Link href="/legal/terminos" className="font-semibold underline" target="_blank">
              términos de uso
            </Link>
            .
          </>
        }
      />
      <Checkbox
        name="acceptPrivacy"
        error={error('acceptPrivacy')}
        label={
          <>
            Autorizo el{' '}
            <Link href="/legal/privacidad" className="font-semibold underline" target="_blank">
              tratamiento de mis datos personales
            </Link>
            .
          </>
        }
      />
      <Button type="submit" size="lg" block disabled={busy}>
        {busy ? 'Creando cuenta…' : 'Crear cuenta'}
      </Button>
      <p className="text-center text-sm text-muted">
        ¿Ya tienes cuenta?{' '}
        <Link href="/ingresar" className="font-semibold text-brand-700 underline">
          Inicia sesión
        </Link>
      </p>
    </form>
  );
}
