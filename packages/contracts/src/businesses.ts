import { z } from 'zod';
import { imageSchema } from './media.js';
import { phoneSchema } from './organizations.js';
import { positionSchema } from './position.js';
import { coverageSchema, saveServiceProfileSchema } from './services.js';
import {
  BRANCH_STATUSES,
  BUSINESS_STATUSES,
  LOCATION_VISIBILITIES,
  VERIFICATION_STATUSES,
} from './statuses.js';

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export const MAX_BUSINESS_CATEGORIES = 10;

const openTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const closeTime = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/);

/**
 * Horario local por día. Un día ausente es un día cerrado; el horario nulo es «sin informar».
 * Si se atiende después de medianoche se divide: hasta las 24:00 y desde las 00:00 del otro día.
 */
const daySchema = z
  .array(z.object({ open: openTime, close: closeTime }))
  .min(1)
  .max(3)
  .refine((ranges) =>
    ranges.every(
      ({ open, close }, index) => open < close && (!index || ranges[index - 1]!.close <= open),
    ),
  );
export const openingHoursSchema = z.partialRecord(z.enum(WEEKDAYS), daySchema);

const locationFields = z.object({
  cityId: z.uuid(),
  neighborhoodId: z.uuid().nullable(),
  address: z.string().trim().min(5).max(200).nullable(),
  addressNotes: z.string().trim().min(1).max(200).nullable(),
  position: positionSchema.nullable(),
});

/** «Pública» exige dirección y punto. «Aproximada» muestra el barrio, así que lo exige. */
function checkVisibility(
  location: z.infer<typeof locationFields> & { visibility: string },
  context: z.RefinementCtx,
) {
  const require = (field: 'address' | 'position' | 'neighborhoodId') => {
    if (location[field] === null) context.addIssue({ code: 'custom', path: [field] });
  };
  if (location.visibility === 'PUBLIC') {
    require('address');
    require('position');
  }
  if (location.visibility === 'APPROXIMATE') require('neighborhoodId');
}

export const locationSchema = locationFields
  .extend({ visibility: z.enum(LOCATION_VISIBILITIES) })
  .superRefine(checkVisibility);
/** Base de quien no atiende en un local: nunca es pública. */
export const privateBaseSchema = locationFields
  .extend({ visibility: z.enum(['APPROXIMATE', 'HIDDEN']) })
  .superRefine(checkVisibility);

export const saveBusinessSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().min(1).max(2000).nullable(),
    whatsappPhone: phoneSchema.nullable(),
    publicPhone: phoneSchema.nullable(),
    primaryCategoryId: z.uuid(),
    otherCategoryIds: z.array(z.uuid()).max(MAX_BUSINESS_CATEGORIES - 1),
  })
  .refine(
    ({ primaryCategoryId, otherCategoryIds }) =>
      new Set([primaryCategoryId, ...otherCategoryIds]).size === otherCategoryIds.length + 1,
    { path: ['otherCategoryIds'] },
  );

/** `isPrimary: false` no quita la marca: para cambiarla se marca otra sucursal. */
export const saveBranchSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: phoneSchema.nullable(),
  whatsappPhone: phoneSchema.nullable(),
  openingHours: openingHoursSchema.nullable(),
  isPrimary: z.boolean(),
  status: z.enum(BRANCH_STATUSES),
  location: locationSchema,
});

export const businessSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  status: z.enum(BUSINESS_STATUSES),
});
export const businessListSchema = z.object({ items: z.array(businessSummarySchema) });

const locationOutputSchema = z.object({
  cityId: z.uuid(),
  neighborhoodId: z.uuid().nullable(),
  address: z.string().nullable(),
  addressNotes: z.string().nullable(),
  position: z.object({ latitude: z.number(), longitude: z.number() }).nullable(),
  visibility: z.enum(LOCATION_VISIBILITIES),
});
export const branchSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  phone: z.string().nullable(),
  whatsappPhone: z.string().nullable(),
  openingHours: openingHoursSchema.nullable(),
  isPrimary: z.boolean(),
  status: z.enum(BRANCH_STATUSES),
  location: locationOutputSchema,
});
/** Vista del panel: incluye direcciones ocultas. Nunca se entrega al público. */
export const businessSchema = businessSummarySchema.extend({
  /** Por qué lo suspendió la plataforma. */
  statusReason: z.string().nullable(),
  logo: imageSchema.nullable(),
  description: z.string().nullable(),
  whatsappPhone: z.string().nullable(),
  publicPhone: z.string().nullable(),
  primaryCategoryId: z.uuid(),
  otherCategoryIds: z.array(z.uuid()),
  branches: z.array(branchSchema),
  privateBase: locationOutputSchema.nullable(),
  serviceProfile: saveServiceProfileSchema.nullable(),
  coverage: coverageSchema.nullable(),
  /** Nulo si nunca se aprobó, o si cambiaron los datos legales y falta comprobarlos. */
  verifiedAt: z.iso.datetime().nullable(),
  /** La más reciente. `message` es lo que pidió la plataforma. */
  verification: z
    .object({ status: z.enum(VERIFICATION_STATUSES), message: z.string().nullable() })
    .nullable(),
});

export type OpeningHours = z.infer<typeof openingHoursSchema>;
export type LocationInput = z.infer<typeof locationSchema>;
export type PrivateBaseInput = z.infer<typeof privateBaseSchema>;
export type BusinessLocation = z.infer<typeof locationOutputSchema>;
export type SaveBusinessInput = z.infer<typeof saveBusinessSchema>;
export type SaveBranchInput = z.infer<typeof saveBranchSchema>;
export type BusinessSummary = z.infer<typeof businessSummarySchema>;
export type Branch = z.infer<typeof branchSchema>;
export type Business = z.infer<typeof businessSchema>;
