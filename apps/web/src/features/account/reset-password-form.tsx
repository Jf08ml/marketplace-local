'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { PASSWORD_MIN_LENGTH } from '@marketplace/contracts/auth-rules';
import { Alert } from '@/components/ui/alert';
import { Button, ButtonLink } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { api, problemMessage } from '@/lib/api';
import { useHashToken } from './use-hash-token';

export function ResetPasswordForm() {
  const token = useHashToken();
  const [state, setState] = useState<'form' | 'done'>('form');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password') ?? '');
    if (password !== String(form.get('confirm') ?? ''))
      return setMessage('Las contraseñas no coinciden.');
    setBusy(true);
    setMessage(null);
    const result = await api('auth/password/reset', { token, password });
    setBusy(false);
    if (result.ok) return setState('done');
    setMessage(
      result.problem.fields?.includes('password')
        ? `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`
        : problemMessage(result.problem, 'El enlace no es válido o ya venció.'),
    );
  }

  if (token === undefined) return null;
  if (!token) {
    return (
      <Alert tone="error" title="Falta el enlace">
        Abre el enlace que te enviamos por correo o{' '}
        <Link href="/cuenta/recuperar" className="underline">
          pide uno nuevo
        </Link>
        .
      </Alert>
    );
  }
  if (state === 'done') {
    return (
      <>
        <Alert tone="success" title="Contraseña actualizada">
          Cerramos todas las sesiones abiertas. Inicia sesión con la contraseña nueva.
        </Alert>
        <ButtonLink href="/ingresar" size="lg" block>
          Iniciar sesión
        </ButtonLink>
      </>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      {message && <Alert tone="error">{message}</Alert>}
      <TextField
        label="Contraseña nueva"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={PASSWORD_MIN_LENGTH}
        hint={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres.`}
        required
      />
      <TextField
        label="Repite la contraseña"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
      />
      <Button type="submit" size="lg" block disabled={busy}>
        {busy ? 'Guardando…' : 'Guardar contraseña'}
      </Button>
    </form>
  );
}
