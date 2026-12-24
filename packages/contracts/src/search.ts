import { z } from 'zod';
import { AVAILABILITIES, MAX_PRICE } from './listings.js';
import { publicListingListSchema } from './public.js';
import { LISTING_TYPES } from './statuses.js';

export const MAX_SEARCH_LENGTH = 100;

const slug = z.string().min(1).max(200);
const price = z.coerce.number().int().min(0).max(MAX_PRICE).optional();

/** Lo escrito en el buscador y sus filtros. Sin palabras útiles no hay resultados. */
export const searchListingsSchema = z.strictObject({
  q: z.string().trim().min(1).max(MAX_SEARCH_LENGTH),
  city: slug,
  category: slug.optional(),
  type: z.enum(LISTING_TYPES).optional(),
  /** Quien no informa el precio queda fuera al filtrar por él. */
  minPrice: price,
  maxPrice: price,
  availability: z.enum(AVAILABILITIES).optional(),
  /** Negocios que muestran estar en el barrio o dicen atenderlo. */
  neighborhood: slug.optional(),
  cursor: z
    .string()
    .regex(/^\d{1,3}\.\d{6}_[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/)
    .optional(),
});
export const searchResultsSchema = publicListingListSchema.extend({
  nextCursor: z.string().nullable(),
});

const word = z.string().trim().min(2).max(60);
/** Con `twoWay` falso, buscar `term` encuentra `expansion`, pero no al revés. */
export const createSynonymSchema = z.object({
  term: word,
  expansion: word,
  twoWay: z.boolean(),
});
export const synonymSchema = createSynonymSchema.extend({ id: z.uuid() });
export const synonymListSchema = z.object({ items: z.array(synonymSchema) });

export type SearchListingsInput = z.infer<typeof searchListingsSchema>;
export type SearchResults = z.infer<typeof searchResultsSchema>;
export type CreateSynonymInput = z.infer<typeof createSynonymSchema>;
export type Synonym = z.infer<typeof synonymSchema>;
