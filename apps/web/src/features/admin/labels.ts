// Solo tipos: así el navegador no carga Zod.
import type { VerificationDecision, VerificationSummary } from '@marketplace/contracts';

type Approval = Extract<VerificationDecision, { decision: 'APPROVE' }>;

export const VERIFICATION_LABELS: Record<VerificationSummary['status'], string> = {
  SUBMITTED: 'Por revisar',
  IN_REVIEW: 'En revisión',
  NEEDS_INFO: 'Espera al negocio',
  APPROVED: 'Aprobada',
  REJECTED: 'Rechazada',
};

export const METHOD_LABELS: Record<Approval['method'], string> = {
  CALL: 'Llamada',
  VISIT: 'Visita',
  PUBLIC_REGISTRY: 'Registro público',
  DOCUMENT_REVIEW: 'Documento mostrado por el titular',
};

export const CHECK_LABELS: Record<Approval['checks'][number], string> = {
  IDENTITY: 'El titular corresponde a los datos legales (obligatorio)',
  CONTACT: 'El teléfono o WhatsApp responde y es del negocio (obligatorio)',
  LOCATION: 'La ubicación o la zona de cobertura es real',
  ACTIVITY: 'El negocio vende u ofrece lo que dice',
};
