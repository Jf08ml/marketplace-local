// Solo tipos: así el navegador no carga Zod.
import type {
  ModerationHistory,
  ReportSummary,
  VerificationDecision,
  VerificationSummary,
} from '@marketplace/contracts';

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

export const REPORT_STATUS_LABELS: Record<ReportSummary['status'], string> = {
  OPEN: 'Por revisar',
  IN_REVIEW: 'En revisión',
  RESOLVED: 'Resuelto con suspensión',
  DISMISSED: 'Desestimado',
};

type Decision = ModerationHistory['items'][number];
export const ACTION_LABELS: Record<Decision['action'], string> = {
  APPROVE: 'Aprobación',
  REJECT: 'Rechazo',
  REQUEST_INFO: 'Pedido de información',
  SUSPEND: 'Suspensión',
  RESTORE: 'Restauración',
};
export const TARGET_LABELS: Record<Decision['target']['type'], string> = {
  LISTING: 'Publicación',
  BUSINESS: 'Negocio',
  ORGANIZATION: 'Organización',
};

const instant = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Bogota',
});
export const formatInstant = (value: string) => instant.format(new Date(value));
