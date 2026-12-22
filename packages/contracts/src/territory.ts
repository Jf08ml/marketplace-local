import { z } from 'zod';
import { LISTING_TYPES } from './statuses.js';

/** `isActive`: el marketplace opera allí. Las demás sirven para direcciones de notificación. */
export const citySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  department: z.string(),
  isActive: z.boolean(),
});
export const cityListSchema = z.object({ items: z.array(citySchema) });
export const neighborhoodSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  zone: z.string().nullable(),
});
export const neighborhoodListSchema = z.object({ items: z.array(neighborhoodSchema) });
/** Lista plana: `parentId` nulo es una categoría; con valor, una subcategoría. */
export const categorySchema = z.object({
  id: z.uuid(),
  parentId: z.uuid().nullable(),
  name: z.string(),
  slug: z.string(),
  allowedListingTypes: z.array(z.enum(LISTING_TYPES)),
});
export const categoryListSchema = z.object({ items: z.array(categorySchema) });

export type City = z.infer<typeof citySchema>;
export type Neighborhood = z.infer<typeof neighborhoodSchema>;
export type Category = z.infer<typeof categorySchema>;
