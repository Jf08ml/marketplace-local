import { z } from 'zod';
import { ORGANIZATION_ROLES, PERMISSIONS } from './access.js';
import { MEMBERSHIP_STATUSES, ORGANIZATION_STATUSES, ORGANIZATION_TYPES } from './statuses.js';

export const LEGAL_DOCUMENT_TYPES = ['NIT', 'CC', 'CE', 'PPT', 'PASSPORT'] as const;

/** Teléfono en formato E.164: «+573001234567». */
export const phoneSchema = z.string().regex(/^\+[1-9][0-9]{7,14}$/);

const DOCUMENT_PATTERNS: Record<(typeof LEGAL_DOCUMENT_TYPES)[number], RegExp> = {
  NIT: /^\d{5,10}$/,
  CC: /^\d{5,10}$/,
  CE: /^[A-Z0-9]{5,20}$/,
  PPT: /^[A-Z0-9]{5,20}$/,
  PASSPORT: /^[A-Z0-9]{5,20}$/,
};

/**
 * Deja una sola forma de escribir cada documento, para que no se registre dos veces.
 * El NIT se guarda sin el dígito de verificación: «900.123.456-7» queda «900123456».
 */
export function normalizeDocumentNumber(type: string, value: string): string {
  const compact = value.toUpperCase().replace(/[\s.]/g, '');
  return (type === 'NIT' ? compact.replace(/-\d$/, '') : compact).replace(/-/g, '');
}

export const saveLegalInfoSchema = z
  .object({
    legalName: z.string().trim().min(2).max(200),
    documentType: z.enum(LEGAL_DOCUMENT_TYPES),
    documentNumber: z.string().trim().min(1).max(30),
    notificationAddress: z.string().trim().min(5).max(200),
    notificationCityId: z.uuid(),
    phone: phoneSchema,
  })
  .transform((legal) => ({
    ...legal,
    documentNumber: normalizeDocumentNumber(legal.documentType, legal.documentNumber),
  }))
  .refine((legal) => DOCUMENT_PATTERNS[legal.documentType].test(legal.documentNumber), {
    path: ['documentNumber'],
  });
export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  type: z.enum(ORGANIZATION_TYPES),
  legalInfo: saveLegalInfoSchema,
});
export const updateMemberSchema = z.object({ role: z.enum(ORGANIZATION_ROLES) });

export const organizationSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  type: z.enum(ORGANIZATION_TYPES),
  status: z.enum(ORGANIZATION_STATUSES),
  role: z.enum(ORGANIZATION_ROLES),
});
export const organizationListSchema = z.object({ items: z.array(organizationSummarySchema) });
/** `permissions` sirve para mostrar u ocultar opciones; la API y la base vuelven a comprobar. */
export const organizationSchema = organizationSummarySchema.extend({
  /** Nulo: la plataforma en una carga asistida, antes de que acepte el propietario. */
  role: z.enum(ORGANIZATION_ROLES).nullable(),
  /** Sin aceptar no se puede publicar ni verificar. */
  ownerAccepted: z.boolean(),
  listingLimit: z.int(),
  permissions: z.array(z.enum(PERMISSIONS)),
});
export const legalInfoSchema = z.object({
  legalName: z.string(),
  documentType: z.enum(LEGAL_DOCUMENT_TYPES),
  documentNumber: z.string(),
  notificationAddress: z.string(),
  notificationCity: z.object({ id: z.uuid(), name: z.string(), department: z.string() }),
  phone: z.string(),
});
/** `email` llega nulo a quien no puede administrar miembros. */
export const memberSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  fullName: z.string().nullable(),
  email: z.string().nullable(),
  role: z.enum(ORGANIZATION_ROLES),
  status: z.enum(MEMBERSHIP_STATUSES),
});
export const memberListSchema = z.object({ items: z.array(memberSchema) });

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type SaveLegalInfoInput = z.infer<typeof saveLegalInfoSchema>;
export type OrganizationSummary = z.infer<typeof organizationSummarySchema>;
export type Organization = z.infer<typeof organizationSchema>;
export type LegalInfo = z.infer<typeof legalInfoSchema>;
export type Member = z.infer<typeof memberSchema>;
