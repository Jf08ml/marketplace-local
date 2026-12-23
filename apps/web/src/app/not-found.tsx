import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/button';

export const metadata: Metadata = { title: 'No encontramos esta página' };

export default function NotFound() {
  return (
    <div className="mx-auto grid max-w-md justify-items-start gap-4 px-4 py-14">
      <h1 className="text-2xl font-bold text-balance">No encontramos esta página</h1>
      <p className="text-muted">
        Puede que la dirección esté mal escrita o que el negocio haya retirado lo que buscas.
      </p>
      <ButtonLink href="/" size="lg">
        Ir al inicio
      </ButtonLink>
    </div>
  );
}
