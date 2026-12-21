'use client';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { api, problemMessage } from '@/lib/api';

/** Pide un correo (reenvío de verificación o recuperación). La respuesta no revela si la cuenta existe. */
export function EmailRequestForm({ path, submitLabel }: { path: string; submitLabel: string }) {
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const result = await api(path, {
      email: String(new FormData(event.currentTarget).get('email') ?? ''),
    });
    setBusy(false);
    if (result.ok) setDone(true);
    else
      setMessage(
        result.problem.status === 400
          ? 'Escribe un correo válido.'
          : problemMessage(result.problem),
      );
  }

  if (done) {
    return (
      <Alert tone="success" title="Revisa tu correo">
        Si hay una cuenta con ese correo, recibirás un enlace en unos minutos. Revisa también la
        carpeta de spam.
      </Alert>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      {message && <Alert tone="error">{message}</Alert>}
      <TextField
        label="Correo"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
      />
      <Button type="submit" size="lg" block disabled={busy}>
        {busy ? 'Enviando…' : submitLabel}
      </Button>
    </form>
  );
}
