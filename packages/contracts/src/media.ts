import { z } from 'zod';
import { MEDIA_STATUSES } from './statuses.js';

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const IMAGE_SIZES = ['small', 'medium', 'large'] as const;

/** Cada propósito se habilita con la función que lo usa. El tipo real lo comprueba el worker. */
export const createUploadSchema = z.object({
  purpose: z.enum(['BUSINESS_LOGO', 'LISTING_IMAGE']),
  filename: z.string().trim().min(1).max(255),
  contentType: z.enum(IMAGE_TYPES),
  sizeBytes: z.int().min(1).max(MAX_IMAGE_BYTES),
});

/** La URL admite un solo `PUT`, con ese mismo tipo y tamaño, durante 5 minutos. */
export const uploadSchema = z.object({ id: z.uuid(), url: z.url() });
export const mediaSchema = z.object({ id: z.uuid(), status: z.enum(MEDIA_STATUSES) });

/** Direcciones públicas de los tres tamaños. */
export const imageSchema = z.object({ small: z.url(), medium: z.url(), large: z.url() });
export const setLogoSchema = z.object({ mediaId: z.uuid() });

export type ImageSize = (typeof IMAGE_SIZES)[number];
export type MediaPurpose = z.infer<typeof createUploadSchema>['purpose'];
export type CreateUploadInput = z.infer<typeof createUploadSchema>;
export type Upload = z.infer<typeof uploadSchema>;
export type Media = z.infer<typeof mediaSchema>;
export type Image = z.infer<typeof imageSchema>;
export type SetLogoInput = z.infer<typeof setLogoSchema>;
