'use client';
import { Alert } from '@/components/ui/alert';
import { buttonClass } from '@/components/ui/button';

/** La API no respondió. Se recarga la página completa: la respuesta fue un 500. */
export default function PublicError() {
  return (
    <div className="mx-auto grid w-full max-w-md gap-4 px-4 py-10">
      <Alert tone="error" title="No pudimos cargar esta página">
        El servicio no responde en este momento. Intenta de nuevo en unos minutos.
      </Alert>
      <button
        type="button"
        className={buttonClass({ size: 'lg', block: true })}
        onClick={() => window.location.reload()}
      >
        Reintentar
      </button>
    </div>
  );
}
