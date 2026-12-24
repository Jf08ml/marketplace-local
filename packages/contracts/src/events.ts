import { z } from 'zod';

/** Intención de contacto: no prueba un mensaje, una venta ni un servicio (documento 05, F9). */
export const CONTACT_CHANNELS = ['WHATSAPP', 'PHONE'] as const;

/** Lo que registra la web de un visitante, sin ningún dato suyo. */
export const publicEventSchema = z.strictObject({
  type: z.literal('CONTACT'),
  channel: z.enum(CONTACT_CHANNELS),
  business: z.string().min(1).max(200),
  /** Si el contacto salió de una publicación. */
  listing: z.string().min(1).max(200).optional(),
  /** Si usó el número propio de una sede: su nombre, que no se repite en el negocio. */
  branch: z.string().min(1).max(120).optional(),
});
export type PublicEvent = z.infer<typeof publicEventSchema>;
