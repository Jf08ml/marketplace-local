import type { Metadata } from 'next';
import { LEGAL_DOCUMENTS } from '@marketplace/contracts/auth-rules';
import { Alert } from '@/components/ui/alert';

export const metadata: Metadata = { title: 'Tratamiento de datos personales' };

export default function LegalPage() {
  return (
    <div className="mx-auto grid max-w-2xl gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold">Tratamiento de datos personales</h1>
      <Alert tone="warning" title="Texto pendiente de revisión legal">
        Esta versión de prueba aún no tiene el texto definitivo. Versión registrada al aceptar:{' '}
        {LEGAL_DOCUMENTS.PRIVACY}.
      </Alert>
    </div>
  );
}
