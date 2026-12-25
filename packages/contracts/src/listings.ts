import { z } from 'zod';
import { imageSchema } from './media.js';
import { LISTING_STATUSES, LISTING_TYPES } from './statuses.js';

export const PRICE_TYPES = ['FIXED', 'FROM', 'ON_REQUEST'] as const;
export const PRICING_MODELS = ['FIXED', 'FROM', 'HOURLY', 'QUOTE'] as const;
export const PRODUCT_UNITS = ['UNIT', 'METER', 'KG', 'BOX', 'PACK', 'OTHER'] as const;
export const AVAILABILITIES = ['IN_STOCK', 'ON_REQUEST', 'OUT_OF_STOCK', 'UNKNOWN'] as const;
export const MAX_LISTING_IMAGES = 8;
export const MAX_BATCH_PHOTOS = 200;
/** Pesos enteros: en Colombia no se usan centavos en estos precios. */
export const MAX_PRICE = 9_999_999_999;

const price = z.int().min(1).max(MAX_PRICE);
const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable();

/** Un solo precio y una sola disponibilidad para todo el negocio, nunca por sucursal (CA-09). */
export const productOfferSchema = z
  .object({
    priceType: z.enum(PRICE_TYPES),
    priceAmount: price.nullable(),
    unit: z.enum(PRODUCT_UNITS),
    availability: z.enum(AVAILABILITIES),
  })
  .refine((offer) => (offer.priceType === 'ON_REQUEST') === (offer.priceAmount === null), {
    path: ['priceAmount'],
  });

/** `visitFeeAmount` cero es visita gratis; nulo, sin informar. */
export const serviceOfferSchema = z
  .object({
    serviceTypeId: z.uuid(),
    pricingModel: z.enum(PRICING_MODELS),
    priceAmount: price.nullable(),
    visitFeeAmount: z.int().min(0).max(MAX_PRICE).nullable(),
  })
  .refine((offer) => (offer.pricingModel === 'QUOTE') === (offer.priceAmount === null), {
    path: ['priceAmount'],
  });

const content = {
  title: z.string().trim().min(5).max(140),
  description: optionalText(5000),
  /** Código propio del comercio. No se repite dentro del negocio. */
  externalRef: optionalText(60),
};
const product = {
  type: z.literal('PRODUCT'),
  ...content,
  brand: optionalText(80),
  modelReference: optionalText(80),
  categoryId: z.uuid(),
  offer: productOfferSchema,
};
/** La categoría de un servicio es la de su tipo de servicio. */
const service = { type: z.literal('SERVICE'), ...content, offer: serviceOfferSchema };

/** Se guarda completa. El tipo no cambia después de crearla. */
export const updateListingSchema = z.discriminatedUnion('type', [
  z.object(product),
  z.object(service),
]);
export const createListingSchema = z.discriminatedUnion('type', [
  z.object({ businessId: z.uuid(), ...product }),
  z.object({ businessId: z.uuid(), ...service }),
]);

/** Reemplaza todas. El orden es el de la lista y la primera es la portada. */
export const setListingImagesSchema = z.object({
  mediaIds: z
    .array(z.uuid())
    .max(MAX_LISTING_IMAGES)
    .refine((ids) => new Set(ids).size === ids.length),
});

/** Solo los nombres de los archivos: aún no se sube nada. */
export const matchPhotosSchema = z.object({
  businessId: z.uuid(),
  names: z.array(z.string().min(1).max(255)).min(1).max(MAX_BATCH_PHOTOS),
});
export const matchedPhotoSchema = z.object({
  name: z.string(),
  listingId: z.uuid().nullable(),
  /** Orden entre las fotos de la misma publicación. */
  position: z.int(),
  problem: z.enum(['NOT_FOUND', 'AMBIGUOUS']).nullable(),
});
export const photoMatchesSchema = z.object({
  /** Una por nombre, en el mismo orden. */
  files: z.array(matchedPhotoSchema),
  listings: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      externalRef: z.string().nullable(),
      /** Fotos que ya tiene. */
      photos: z.int(),
    }),
  ),
});

export const listListingsSchema = z.object({
  businessId: z.uuid().optional(),
  status: z.enum(LISTING_STATUSES).optional(),
  cursor: z.uuid().optional(),
});

export const listingSummarySchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  type: z.enum(LISTING_TYPES),
  title: z.string(),
  status: z.enum(LISTING_STATUSES),
  cover: imageSchema.nullable(),
  priceType: z.enum([...PRICE_TYPES, 'HOURLY', 'QUOTE']),
  priceAmount: z.number().nullable(),
  /** Nula en los servicios. */
  availability: z.enum(AVAILABILITIES).nullable(),
});
/** Sin estado indicado, las archivadas no se incluyen. */
export const listingListSchema = z.object({
  items: z.array(listingSummarySchema),
  nextCursor: z.uuid().nullable(),
  /** Las que cuentan para el límite de la organización, sin importar el filtro. */
  used: z.int(),
});

const output = {
  id: z.uuid(),
  businessId: z.uuid(),
  slug: z.string(),
  status: z.enum(LISTING_STATUSES),
  statusReason: z.string().nullable(),
  /** Sin dirección si el almacenamiento no está configurado. */
  images: z.array(z.object({ mediaId: z.uuid(), image: imageSchema.nullable() })),
  /** Última vez que el negocio informó o confirmó el precio y la disponibilidad. */
  lastConfirmedAt: z.iso.datetime(),
};
export const listingSchema = z.discriminatedUnion('type', [
  z.object({ ...output, ...product }),
  z.object({ ...output, ...service, categoryId: z.uuid() }),
]);

export type ProductOffer = z.infer<typeof productOfferSchema>;
export type ServiceOffer = z.infer<typeof serviceOfferSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
export type CreateListingInput = z.infer<typeof createListingSchema>;
export type SetListingImagesInput = z.infer<typeof setListingImagesSchema>;
export type MatchPhotosInput = z.infer<typeof matchPhotosSchema>;
export type MatchedPhoto = z.infer<typeof matchedPhotoSchema>;
export type PhotoMatches = z.infer<typeof photoMatchesSchema>;
export type ListListingsInput = z.infer<typeof listListingsSchema>;
export type ListingSummary = z.infer<typeof listingSummarySchema>;
export type ListingList = z.infer<typeof listingListSchema>;
export type Listing = z.infer<typeof listingSchema>;
export type ListingStatus = Listing['status'];
