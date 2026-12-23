import { z } from 'zod';
import { ORGANIZATION_ROLES } from './access.js';
import { emailSchema } from './auth.js';

/** Invitar de nuevo al mismo correo reemplaza la invitación y su enlace. */
export const createInvitationSchema = emailSchema.extend({ role: z.enum(ORGANIZATION_ROLES) });

/** Vista de quien administra el equipo. */
export const invitationSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  role: z.enum(ORGANIZATION_ROLES),
  expiresAt: z.iso.datetime(),
  expired: z.boolean(),
});
export const invitationListSchema = z.object({ items: z.array(invitationSchema) });

/** Vista de la persona invitada. */
export const receivedInvitationSchema = z.object({
  id: z.uuid(),
  organizationName: z.string(),
  role: z.enum(ORGANIZATION_ROLES),
});
export const receivedInvitationListSchema = z.object({ items: z.array(receivedInvitationSchema) });
/** Lo que muestra el enlace del correo, también sin sesión. */
export const invitationPreviewSchema = receivedInvitationSchema.extend({ email: z.string() });
export const acceptedInvitationSchema = z.object({ organizationId: z.uuid() });

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type Invitation = z.infer<typeof invitationSchema>;
export type ReceivedInvitation = z.infer<typeof receivedInvitationSchema>;
export type InvitationPreview = z.infer<typeof invitationPreviewSchema>;
