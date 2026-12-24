import { z } from 'zod';
import { AVAILABILITIES, MAX_PRICE } from './listings.js';
import { positionSchema } from './position.js';
import { publicListingCardSchema, publicListingListSchema } from './public.js';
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

export const SEARCH_RADII_KM = [2, 5, 10, 20] as const;
export const SEARCH_ORDERS = ['RELEVANCE', 'DISTANCE'] as const;

const nearby = {
  /** El punto de la persona, que no se guarda ni se registra, o el centro de un barrio. */
  near: z.union([z.strictObject(positionSchema.shape), z.strictObject({ neighborhood: slug })]),
  radiusKm: z.literal(SEARCH_RADII_KM).default(5),
  /** `RELEVANCE` también tiene en cuenta la distancia. */
  order: z.enum(SEARCH_ORDERS).default('RELEVANCE'),
};
export const searchNearbySchema = searchListingsSchema.extend(nearby);
export const searchSitesSchema = searchListingsSchema
  .omit({ cursor: true })
  .extend({ ...nearby, near: nearby.near.optional() });

export const nearbyResultsSchema = z.object({
  items: z.array(
    publicListingCardSchema.extend({
      near: z.object({
        /** Hasta la sede visible más cercana, de a 100 m. No indica que allí haya existencias. */
        distanceM: z.int().nullable(),
        /** Medida hasta el centro del barrio. */
        approximate: z.boolean(),
        /** `ASK`: atiende por radio o por barrios, y no se dice si llega al punto. */
        coverage: z.enum(['COVERED', 'ASK']).nullable(),
      }),
    }),
  ),
  nextCursor: z.string().nullable(),
  /** Falso si el barrio elegido aún no tiene centro. */
  hasDistances: z.boolean(),
});

/** Sedes visibles de los negocios que publican los primeros resultados. */
export const searchSitesResultSchema = z.object({
  sites: z.array(
    z.object({
      business: z.object({ name: z.string(), slug: z.string() }),
      /** Nulo si no atiende en un local. */
      branch: z.string().nullable(),
      position: positionSchema,
      /** El centro del barrio, no el lugar. */
      approximate: z.boolean(),
      /** Algunas de sus publicaciones encontradas, y cuántas son. */
      listings: z.array(z.object({ title: z.string(), slug: z.string() })),
      total: z.int(),
    }),
  ),
  /** Publicaciones encontradas cuyo negocio no muestra un punto. */
  withoutSite: z.int(),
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
export type SearchNearbyInput = z.infer<typeof searchNearbySchema>;
export type SearchSitesInput = z.infer<typeof searchSitesSchema>;
export type NearbyResults = z.infer<typeof nearbyResultsSchema>;
export type SearchSites = z.infer<typeof searchSitesResultSchema>;
export type SearchResults = z.infer<typeof searchResultsSchema>;
export type CreateSynonymInput = z.infer<typeof createSynonymSchema>;
export type Synonym = z.infer<typeof synonymSchema>;
