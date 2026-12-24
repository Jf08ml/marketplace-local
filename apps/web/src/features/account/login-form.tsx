'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { api, problemMessage } from '@/lib/api';

/** `next`: a dónde seguir. Ya viene comprobado por la página. */
export function LoginForm({ next = '/cuenta' }: { next?: string }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setMessage(null);
    const result = await api<{ twoFactor: string }>('auth/login', {
      email: String(form.get('email') ?? ''),
      password: String(form.get('password') ?? ''),
    });
    setBusy(false);
    if (result.ok) {
      router.push(result.data.twoFactor === 'NOT_REQUIRED' ? next : '/admin/segundo-factor');
      router.refresh();
      return;
    }
    setPending(result.problem.status === 403);
    setMessage(
      result.problem.status === 400
        ? 'Escribe tu correo y tu contraseña.'
        : problemMessage(result.problem),
    );
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      {message && (
        <Alert tone="error">
          {message}
          {pending && (
            <>
              {' '}
              <Link href="/cuenta/verificar" className="font-semibold underline">
                Pedir un enlace nuevo
              </Link>
            </>
          )}
        </Alert>
      )}
      <TextField
        label="Correo"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
      />
      <TextField
        label="Contraseña"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      <Button type="submit" size="lg" block disabled={busy}>
        {busy ? 'Ingresando…' : 'Iniciar sesión'}
      </Button>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/cuenta/recuperar" className="font-semibold text-brand-700 underline">
          Olvidé mi contraseña
        </Link>
        <Link href="/registro" className="font-semibold text-brand-700 underline">
          Crear cuenta
        </Link>
      </div>
    </form>
  );
}
