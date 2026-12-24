import { z } from 'zod';
import { ORGANIZATION_ROLES } from './access.js';
import { emailSchema } from './auth.js';
import { businessSchema, businessSummarySchema } from './businesses.js';
import { listingSchema } from './listings.js';
import { organizationSchema } from './organizations.js';
import {
  LISTING_TYPES,
  ORGANIZATION_STATUSES,
  ORGANIZATION_TYPES,
  VERIFICATION_CHECKS,
  VERIFICATION_METHODS,
  VERIFICATION_STATUSES,
} from './statuses.js';

const message = z.string().trim().min(10).max(500);

/** Aprobar exige identidad y contacto (documento 08). Se guarda qué se comprobó, no documentos. */
export const verificationDecisionSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('APPROVE'),
    method: z.enum(VERIFICATION_METHODS),
    checks: z
      .array(z.enum(VERIFICATION_CHECKS))
      .max(VERIFICATION_CHECKS.length)
      .refine((checks) => new Set(checks).size === checks.length)
      .refine((checks) => checks.includes('IDENTITY') && checks.includes('CONTACT')),
  }),
  z.object({ decision: z.enum(['REQUEST_INFO', 'REJECT']), message }),
]);
/** `notified`: si el correo a los propietarios salió. La decisión queda guardada igual. */
export const verificationResultSchema = z.object({ notified: z.boolean() });

const organizationRef = z.object({ id: z.uuid(), name: z.string() });
export const verificationSummarySchema = z.object({
  id: z.uuid(),
  status: z.enum(VERIFICATION_STATUSES),
  submittedAt: z.iso.datetime(),
  business: businessSummarySchema,
  organization: organizationRef,
});
export const verificationListSchema = z.object({ items: z.array(verificationSummarySchema) });
export const verificationSchema = verificationSummarySchema.extend({
  message: z.string().nullable(),
  business: businessSchema,
});

export const listingDecisionSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('APPROVE') }),
  z.object({ decision: z.literal('REJECT'), reason: message }),
]);
const listingItemSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  type: z.enum(LISTING_TYPES),
  business: businessSummarySchema,
});
export const listingReviewListSchema = z.object({
  items: z.array(listingItemSchema),
  /** Las que la plataforma retiró, para restaurarlas. */
  suspended: z.array(listingItemSchema),
});
export const listingReviewSchema = z.object({
  listing: listingSchema,
  business: businessSummarySchema,
});

/** Alta asistida: sin propietario ni datos legales, que los escribe quien acepta. */
export const createAssistedOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  type: z.enum(ORGANIZATION_TYPES),
});
export const inviteOwnerSchema = emailSchema;
export const listingLimitSchema = z.object({
  listingLimit: z.int().min(0).max(10_000),
  reason: message,
});
export const accessReasonSchema = z.object({ reason: message });
export const searchOrganizationsSchema = z.object({
  q: z.string().trim().max(120).optional(),
});

export const adminOrganizationSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  type: z.enum(ORGANIZATION_TYPES),
  status: z.enum(ORGANIZATION_STATUSES),
  ownerAccepted: z.boolean(),
});
export const adminOrganizationListSchema = z.object({
  items: z.array(adminOrganizationSummarySchema),
});
export const adminOrganizationSchema = adminOrganizationSummarySchema.extend({
  listingLimit: organizationSchema.shape.listingLimit,
  businesses: z.array(businessSummarySchema),
  hasOwner: z.boolean(),
  /** Solo antes de que el propietario acepte. */
  ownerInvitation: z
    .object({
      email: z.string(),
      role: z.enum(ORGANIZATION_ROLES),
      expiresAt: z.iso.datetime(),
      expired: z.boolean(),
    })
    .nullable(),
});

export type VerificationDecision = z.infer<typeof verificationDecisionSchema>;
export type VerificationSummary = z.infer<typeof verificationSummarySchema>;
export type Verification = z.infer<typeof verificationSchema>;
export type VerificationResult = z.infer<typeof verificationResultSchema>;
export type ListingDecision = z.infer<typeof listingDecisionSchema>;
export type ListingReviewList = z.infer<typeof listingReviewListSchema>;
export type ListingReview = z.infer<typeof listingReviewSchema>;
export type CreateAssistedOrganizationInput = z.infer<typeof createAssistedOrganizationSchema>;
export type ListingLimitInput = z.infer<typeof listingLimitSchema>;
export type AdminOrganizationSummary = z.infer<typeof adminOrganizationSummarySchema>;
export type AdminOrganization = z.infer<typeof adminOrganizationSchema>;
