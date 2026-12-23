import type { Business, Organization } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { missingRequirements } from './requirements';
import { SubmitVerification } from './submit-verification';

const date = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeZone: 'America/Bogota' });

/** En qué va la verificación y qué puede hacer el negocio (documento 05, F3 y F4). */
export function VerificationStatus({
  organization,
  business,
}: {
  organization: Organization;
  business: Business;
}) {
  const { status, verification, verifiedAt } = business;
  if (status === 'SUSPENDED' || status === 'ARCHIVED') return null;
  if (verification?.status === 'SUBMITTED' || verification?.status === 'IN_REVIEW') {
    return (
      <Alert title="Estamos verificando los datos">
        {status === 'ACTIVE'
          ? 'Cambiaron los datos legales y los comprobaremos de nuevo. Tu negocio sigue visible.'
          : 'Te avisaremos por correo. Mientras tanto puedes preparar publicaciones: se mostrarán al aprobarlo.'}
      </Alert>
    );
  }
  const needsInfo = verification?.status === 'NEEDS_INFO';
  if (status === 'ACTIVE' && !needsInfo) {
    return verifiedAt ? (
      <p className="text-sm text-muted">
        Datos verificados el {date.format(new Date(verifiedAt))}.
      </p>
    ) : null;
  }

  const missing = missingRequirements(business, organization.ownerAccepted);
  const canSubmit = organization.permissions.includes('business.manage');
  return (
    <>
      {verification?.message && (needsInfo || status === 'REJECTED') && (
        <Alert
          tone="warning"
          title={needsInfo ? 'Falta información para verificarlo' : 'No pudimos verificarlo'}
        >
          <p className="break-words whitespace-pre-line">{verification.message}</p>
        </Alert>
      )}
      <Card className="grid gap-3">
        <h2 className="font-semibold">Verificación</h2>
        {missing.length > 0 ? (
          <div className="grid gap-2">
            <p>Para enviarlo a verificación falta:</p>
            <ul className="list-disc pl-5">
              {missing.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted">
              Comprobaremos la identidad del titular y el contacto. Tus publicaciones se mostrarán
              cuando lo aprobemos.
            </p>
            {canSubmit ? (
              <SubmitVerification
                orgId={organization.id}
                businessId={business.id}
                again={needsInfo || status === 'REJECTED'}
              />
            ) : (
              <p className="text-sm">Un propietario o administrador puede enviarlo.</p>
            )}
          </>
        )}
      </Card>
    </>
  );
}
