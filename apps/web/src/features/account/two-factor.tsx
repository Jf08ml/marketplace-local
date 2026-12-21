'use client';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button, ButtonLink } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { api, problemMessage } from '@/lib/api';

type Stage = 'setup' | 'verify' | 'done';

export function TwoFactor({ enabled }: { enabled: boolean }) {
  const [stage, setStage] = useState<Stage>(enabled ? 'verify' : 'setup');
  const [secret, setSecret] = useState<{ secret: string; uri: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [useBackup, setUseBackup] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    const result = await api<{ secret: string; uri: string }>('auth/two-factor/setup', {});
    setBusy(false);
    if (result.ok) setSecret(result.data);
    else setMessage(problemMessage(result.problem));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get('code') ?? '')
      .trim()
      .toLowerCase();
    setBusy(true);
    setMessage(null);
    if (stage === 'setup') {
      const result = await api<{ backupCodes: string[] }>('auth/two-factor/enable', {
        code: value,
      });
      setBusy(false);
      if (!result.ok) return setMessage(problemMessage(result.problem, 'El código no es válido.'));
      setCodes(result.data.backupCodes);
      return setStage('done');
    }
    const result = await api(
      'auth/two-factor/verify',
      useBackup ? { backupCode: value } : { code: value },
    );
    setBusy(false);
    if (!result.ok) return setMessage(problemMessage(result.problem, 'El código no es válido.'));
    setStage('done');
  }

  if (stage === 'done') {
    return (
      <>
        <Alert tone="success" title="Segundo factor comprobado">
          Esta sesión puede entrar a la administración durante 12 horas como máximo.
        </Alert>
        {codes && (
          <div className="grid gap-3">
            <h2 className="font-semibold">Códigos de respaldo</h2>
            <p className="text-sm text-muted">
              Guárdalos fuera del celular. Cada uno sirve una sola vez si pierdes la aplicación. No
              los volveremos a mostrar.
            </p>
            <ul className="grid grid-cols-2 gap-2 font-mono text-sm">
              {codes.map((code) => (
                <li key={code} className="rounded-lg bg-stone-100 px-3 py-2">
                  {code}
                </li>
              ))}
            </ul>
          </div>
        )}
        <ButtonLink href="/cuenta" variant="secondary">
          Volver a mi cuenta
        </ButtonLink>
      </>
    );
  }

  return (
    <>
      {message && <Alert tone="error">{message}</Alert>}
      {stage === 'setup' && !secret && (
        <>
          <p className="text-muted">
            Necesitas una aplicación de autenticación en el celular (por ejemplo, la de tu proveedor
            de correo o una de código abierto).
          </p>
          <Button size="lg" block onClick={start} disabled={busy}>
            Empezar
          </Button>
        </>
      )}
      {stage === 'setup' && secret && (
        <ol className="grid list-decimal gap-3 pl-5 text-sm">
          <li>
            En la aplicación, agrega una cuenta con esta clave:
            <code className="mt-2 block break-all rounded-lg bg-stone-100 px-3 py-2 font-mono">
              {secret.secret}
            </code>
            <a
              href={secret.uri}
              className="mt-1 inline-block font-semibold text-brand-700 underline"
            >
              Abrir en la aplicación (desde el celular)
            </a>
          </li>
          <li>Escribe el código de 6 dígitos que muestra.</li>
        </ol>
      )}
      {(stage === 'verify' || secret) && (
        <form onSubmit={submit} noValidate className="grid gap-4">
          <TextField
            key={useBackup ? 'backup' : 'code'}
            label={useBackup ? 'Código de respaldo' : 'Código de 6 dígitos'}
            name="code"
            autoComplete="one-time-code"
            inputMode={useBackup ? 'text' : 'numeric'}
            maxLength={useBackup ? 11 : 6}
            required
          />
          <Button type="submit" size="lg" block disabled={busy}>
            Comprobar
          </Button>
          {stage === 'verify' && (
            <Button variant="ghost" onClick={() => setUseBackup(!useBackup)}>
              {useBackup ? 'Usar el código de la aplicación' : 'Usar un código de respaldo'}
            </Button>
          )}
        </form>
      )}
    </>
  );
}
