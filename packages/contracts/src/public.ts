import { z } from 'zod';
import { openingHoursSchema } from './businesses.js';
import { AVAILABILITIES, PRICE_TYPES, PRICING_MODELS, PRODUCT_UNITS } from './listings.js';
import { imageSchema } from './media.js';
import { positionSchema } from './position.js';
import { LISTING_TYPES } from './statuses.js';

/** Lo que ve cualquier visitante. Sale solo de las vistas `pub`. */

const slug = z.string().min(1).max(200);
const linkSchema = z.object({ name: z.string(), slug: z.string() });

/** Una ubicación oculta no se entrega. En una aproximada solo hay barrio (CA-08). */
const publicLocationSchema = z.object({
  visibility: z.enum(['PUBLIC', 'APPROXIMATE']),
  city: z.string(),
  neighborhood: z.string().nullable(),
  address: z.string().nullable(),
  addressNotes: z.string().nullable(),
  /** Solo si es pública, para «Cómo llegar». */
  position: positionSchema.nullable(),
});

export const publicBusinessSchema = z.object({
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  logo: imageSchema.nullable(),
  /** La plataforma comprobó identidad y contacto. No certifica calidad. */
  verified: z.boolean(),
  publicPhone: z.string().nullable(),
  whatsappPhone: z.string().nullable(),
  city: linkSchema.nullable(),
  /** La principal primero. */
  categories: z.array(linkSchema),
  branches: z.array(
    z.object({
      name: z.string(),
      phone: z.string().nullable(),
      /** Sustituye al del negocio. */
      whatsappPhone: z.string().nullable(),
      openingHours: openingHoursSchema.nullable(),
      location: publicLocationSchema.nullable(),
    }),
  ),
  /** De quien no atiende en un local: solo el barrio, si lo quiso mostrar. */
  privateBase: publicLocationSchema.nullable(),
  serviceProfile: z
    .object({
      headline: z.string().nullable(),
      bio: z.string().nullable(),
      yearsExperience: z.int().nullable(),
      providesWarranty: z.boolean().nullable(),
      serviceTypes: z.array(z.string()),
    })
    .nullable(),
  /** De un radio no se dice el centro ni la distancia. */
  coverage: z
    .object({
      type: z.enum(['CITY', 'NEIGHBORHOOD', 'RADIUS']),
      city: z.string(),
      neighborhoods: z.array(z.string()),
    })
    .nullable(),
});

const listing = {
  slug: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  category: linkSchema,
  images: z.array(imageSchema),
  lastConfirmedAt: z.iso.datetime(),
  business: publicBusinessSchema,
};
export const publicListingSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('PRODUCT'),
    ...listing,
    brand: z.string().nullable(),
    modelReference: z.string().nullable(),
    offer: z.object({
      priceType: z.enum(PRICE_TYPES),
      priceAmount: z.number().nullable(),
      unit: z.enum(PRODUCT_UNITS),
      availability: z.enum(AVAILABILITIES),
    }),
  }),
  z.object({
    type: z.literal('SERVICE'),
    ...listing,
    /** Nulo si el tipo de servicio se retiró del catálogo. */
    serviceType: z.string().nullable(),
    offer: z.object({
      pricingModel: z.enum(PRICING_MODELS),
      priceAmount: z.number().nullable(),
      visitFeeAmount: z.number().nullable(),
    }),
  }),
]);

export const publicListingCardSchema = z.object({
  slug: z.string(),
  type: z.enum(LISTING_TYPES),
  title: z.string(),
  cover: imageSchema.nullable(),
  priceType: z.enum([...PRICE_TYPES, 'HOURLY', 'QUOTE']),
  priceAmount: z.number().nullable(),
  /** Nula en los servicios. */
  availability: z.enum(AVAILABILITIES).nullable(),
  business: linkSchema.extend({ verified: z.boolean() }),
});
export const publicListingListSchema = z.object({
  items: z.array(publicListingCardSchema),
  nextCursor: z.uuid().nullable(),
});

/** De un negocio, o de una categoría (con sus subcategorías) en una ciudad. */
export const listPublicListingsSchema = z.union([
  z.strictObject({ business: slug, cursor: z.uuid().optional() }),
  z.strictObject({ city: slug, category: slug, cursor: z.uuid().optional() }),
]);

/** Identificadores de todas las páginas con contenido. */
export const publicPagesSchema = z.object({
  businesses: z.array(z.string()),
  listings: z.array(z.string()),
  categories: z.array(z.object({ city: z.string(), category: z.string() })),
});

export type PublicBusiness = z.infer<typeof publicBusinessSchema>;
export type PublicListing = z.infer<typeof publicListingSchema>;
export type PublicListingCard = z.infer<typeof publicListingCardSchema>;
export type PublicListingList = z.infer<typeof publicListingListSchema>;
export type ListPublicListingsInput = z.infer<typeof listPublicListingsSchema>;
export type PublicPages = z.infer<typeof publicPagesSchema>;
