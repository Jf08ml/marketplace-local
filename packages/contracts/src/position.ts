import { z } from 'zod';

/** Límites aproximados de Colombia: detectan coordenadas invertidas o de otro país. */
export const positionSchema = z.object({
  latitude: z.number().min(-5).max(14),
  longitude: z.number().min(-82).max(-66),
});
