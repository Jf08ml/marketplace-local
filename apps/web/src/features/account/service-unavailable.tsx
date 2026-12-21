'use client';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

/** La API no respondió: ni se muestra la cuenta ni se envía a iniciar sesión. */
export function ServiceUnavailable() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="mx-auto grid w-full max-w-md gap-4 px-4 py-10">
      <Alert tone="error" title="No pudimos cargar tu cuenta">
        El servicio no responde en este momento. Tus datos no se han perdido. Intenta de nuevo en
        unos minutos.
      </Alert>
      <Button
        size="lg"
        block
        disabled={pending}
        onClick={() => startTransition(() => router.refresh())}
      >
        {pending ? 'Reintentando…' : 'Reintentar'}
      </Button>
    </div>
  );
}
