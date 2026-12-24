import { z } from 'zod';
import { businessSummarySchema } from './businesses.js';
import {
  LISTING_STATUSES,
  MODERATION_ACTIONS,
  MODERATION_TARGETS,
  REPORT_REASONS,
  REPORT_STATUSES,
  REPORT_TARGETS,
} from './statuses.js';

const reason = z.string().trim().min(10).max(500);

/** Se reporta lo que está a la vista, por su dirección pública. «Otro» exige explicarlo. */
export const createReportSchema = z
  .object({
    type: z.enum(REPORT_TARGETS),
    slug: z.string().min(1).max(200),
    reason: z.enum(REPORT_REASONS),
    details: z.string().trim().min(1).max(1000).nullable(),
  })
  .refine(({ reason, details }) => reason !== 'OTHER' || (details?.length ?? 0) >= 10, {
    path: ['details'],
  });

export const moderateSchema = z.object({ action: z.enum(['SUSPEND', 'RESTORE']), reason });
/** `target`: qué se suspende. De una publicación reportada también se puede suspender el negocio. */
export const reportDecisionSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('DISMISS'), reason }),
  z.object({ decision: z.literal('SUSPEND'), target: z.enum(REPORT_TARGETS), reason }),
]);

export const reportSummarySchema = z.object({
  id: z.uuid(),
  status: z.enum(REPORT_STATUSES),
  reason: z.enum(REPORT_REASONS),
  createdAt: z.iso.datetime(),
  /** Nula si se reportó el negocio. */
  listing: z
    .object({
      id: z.uuid(),
      title: z.string(),
      slug: z.string(),
      status: z.enum(LISTING_STATUSES),
    })
    .nullable(),
  business: businessSummarySchema,
  organization: z.object({ id: z.uuid(), name: z.string() }),
});
export const reportListSchema = z.object({ items: z.array(reportSummarySchema) });
/** Quién reportó no se entrega a nadie. */
export const reportSchema = reportSummarySchema.extend({
  details: z.string().nullable(),
  /** Otros reportes de lo mismo, del más nuevo al más antiguo. */
  others: z.array(
    z.object({
      id: z.uuid(),
      status: z.enum(REPORT_STATUSES),
      reason: z.enum(REPORT_REASONS),
      details: z.string().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
});

export const moderationHistorySchema = z.object({
  items: z.array(
    z.object({
      id: z.uuid(),
      action: z.enum(MODERATION_ACTIONS),
      target: z.object({ type: z.enum(MODERATION_TARGETS), name: z.string() }),
      reason: z.string().nullable(),
      createdAt: z.iso.datetime(),
      /** Lo decidió quien consulta. */
      own: z.boolean(),
    }),
  ),
});

export type CreateReportInput = z.infer<typeof createReportSchema>;
export type ModerateInput = z.infer<typeof moderateSchema>;
export type ReportDecision = z.infer<typeof reportDecisionSchema>;
export type ReportSummary = z.infer<typeof reportSummarySchema>;
export type ReportList = z.infer<typeof reportListSchema>;
export type Report = z.infer<typeof reportSchema>;
export type ModerationHistory = z.infer<typeof moderationHistorySchema>;
export type ModerationTarget = (typeof MODERATION_TARGETS)[number];
