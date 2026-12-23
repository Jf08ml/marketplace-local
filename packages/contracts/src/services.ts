import { z } from 'zod';
import { positionSchema } from './position.js';

export const MAX_SERVICE_TYPES = 20;
export const COVERAGE_RADIUS = { min: 500, max: 50_000 } as const;

export const serviceTypeSchema = z.object({
  id: z.uuid(),
  categoryId: z.uuid(),
  name: z.string(),
  slug: z.string(),
});
export const serviceTypeListSchema = z.object({ items: z.array(serviceTypeSchema) });

const unique = (ids: string[]) => new Set(ids).size === ids.length;

/** `providesWarranty` nulo es «sin informar». La experiencia la declara el negocio. */
export const saveServiceProfileSchema = z.object({
  headline: z.string().trim().min(5).max(120).nullable(),
  bio: z.string().trim().min(1).max(2000).nullable(),
  yearsExperience: z.int().min(0).max(80).nullable(),
  acceptsRequests: z.boolean(),
  providesWarranty: z.boolean().nullable(),
  serviceTypeIds: z.array(z.uuid()).min(1).max(MAX_SERVICE_TYPES).refine(unique),
});

/**
 * Dónde atiende a domicilio: toda la ciudad, unos barrios o un radio. Se guarda completa, de una
 * sola forma a la vez. El centro del radio puede ser una casa: solo lo ve la organización.
 */
export const coverageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('CITY'), cityId: z.uuid() }),
  z.object({
    type: z.literal('NEIGHBORHOOD'),
    cityId: z.uuid(),
    neighborhoodIds: z.array(z.uuid()).min(1).max(500).refine(unique),
  }),
  z.object({
    type: z.literal('RADIUS'),
    cityId: z.uuid(),
    center: positionSchema,
    radiusM: z.int().min(COVERAGE_RADIUS.min).max(COVERAGE_RADIUS.max),
  }),
]);

export type ServiceType = z.infer<typeof serviceTypeSchema>;
export type ServiceProfile = z.infer<typeof saveServiceProfileSchema>;
export type Coverage = z.infer<typeof coverageSchema>;
