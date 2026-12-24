import { z } from 'zod';
import { searchListingsSchema } from './search.js';

/** Intención de contacto: no prueba un mensaje, una venta ni un servicio (documento 05, F9). */
export const CONTACT_CHANNELS = ['WHATSAPP', 'PHONE'] as const;
/** Desde dónde se llegó. `EXTERNAL`: otro sitio, un enlace compartido o la dirección escrita. */
export const VIEW_SOURCES = [
  'SEARCH',
  'CATEGORY',
  'BUSINESS',
  'LISTING',
  'OTHER',
  'EXTERNAL',
] as const;

const slug = z.string().min(1).max(200);

/** Lo que registra la web de un visitante, sin ningún dato suyo. */
export const publicEventSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('CONTACT'),
    channel: z.enum(CONTACT_CHANNELS),
    business: slug,
    /** Si el contacto salió de una publicación. */
    listing: slug.optional(),
    /** Si usó el número propio de una sede: su nombre, que no se repite en el negocio. */
    branch: z.string().min(1).max(120).optional(),
  }),
  z.strictObject({
    type: z.literal('VIEW'),
    business: slug,
    /** Sin ella, es la página del negocio. */
    listing: slug.optional(),
    source: z.enum(VIEW_SOURCES),
  }),
  z.strictObject({
    type: z.literal('SEARCH'),
    /** Sin `cursor`: «Ver más» no es otra búsqueda. */
    search: searchListingsSchema.omit({ cursor: true }).extend({
      /** Buscó cerca de un punto. Nunca se dice cuál. */
      nearby: z.literal('true').optional(),
    }),
    /** Cuántos mostró la primera página. */
    results: z.int().min(0).max(100),
  }),
]);

export const SEARCH_TERM_CLASSES = [
  'NO_SUPPLY',
  'MISSING_SYNONYM',
  'TYPO',
  'OUT_OF_SCOPE',
  'SPAM',
] as const;

/** Lo que se buscó sin filtros y no encontró nada, junto por término. */
export const searchTermSchema = z.object({
  term: z.string(),
  /** Como lo escribió la última persona. */
  example: z.string(),
  /** Personas distintas cada día: quien repite el mismo día cuenta una vez. */
  searches: z.int(),
  lastSearchedAt: z.iso.datetime(),
  classification: z.enum(SEARCH_TERM_CLASSES).nullable(),
  notes: z.string().nullable(),
});
export const searchTermListSchema = z.object({
  items: z.array(searchTermSchema),
  /** Términos sin clasificar buscados 2 veces o más: la meta semanal es cero. */
  pendingRepeated: z.int(),
});
export const listSearchTermsSchema = z.strictObject({
  reviewed: z.stringbool().default(false),
});
export const reviewSearchTermSchema = z.object({
  term: z.string().min(1).max(200),
  classification: z.enum(SEARCH_TERM_CLASSES),
  notes: z.string().trim().min(1).max(300).nullable(),
});

export type PublicEvent = z.infer<typeof publicEventSchema>;
export type EventOf<T extends PublicEvent['type']> = Extract<PublicEvent, { type: T }>;
export type ViewSource = (typeof VIEW_SOURCES)[number];
export type SearchTermClass = (typeof SEARCH_TERM_CLASSES)[number];
export type SearchTerm = z.infer<typeof searchTermSchema>;
export type SearchTermList = z.infer<typeof searchTermListSchema>;
export type ReviewSearchTermInput = z.infer<typeof reviewSearchTermSchema>;
