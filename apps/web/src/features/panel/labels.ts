// Solo tipos: así el navegador no carga Zod.
import type { LegalInfo, OrganizationRole, OrganizationSummary } from '@marketplace/contracts';

export const ROLE_LABELS: Record<OrganizationRole, string> = {
  OWNER: 'Propietario',
  ADMIN: 'Administrador',
  EMPLOYEE: 'Empleado',
};

export const TYPE_LABELS: Record<OrganizationSummary['type'], string> = {
  COMPANY: 'Empresa o negocio',
  INDIVIDUAL: 'Persona que trabaja por su cuenta',
};

export const DOCUMENT_LABELS: Record<LegalInfo['documentType'], string> = {
  NIT: 'NIT',
  CC: 'Cédula de ciudadanía',
  CE: 'Cédula de extranjería',
  PPT: 'Permiso por protección temporal (PPT)',
  PASSPORT: 'Pasaporte',
};
