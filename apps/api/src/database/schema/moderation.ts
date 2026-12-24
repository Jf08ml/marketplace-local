import {
  MODERATION_ACTIONS,
  MODERATION_TARGETS,
  REPORT_REASONS,
  REPORT_STATUSES,
  REPORT_TARGETS,
} from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, instant, oneOf, updatedAt } from './columns.js';
import { users } from './identity.js';

/** `target_id` no tiene clave foránea: apunta a tablas distintas y lo comprueba la función. */
export const reports = pgTable(
  'reports',
  {
    id: id(),
    reporterUserId: uuid()
      .notNull()
      .references(() => users.id),
    targetType: text({ enum: REPORT_TARGETS }).notNull(),
    targetId: uuid().notNull(),
    reason: text({ enum: REPORT_REASONS }).notNull(),
    details: text(),
    status: text({ enum: REPORT_STATUSES }).notNull().default('OPEN'),
    assignedTo: uuid().references(() => users.id),
    resolvedAt: instant(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('reports_open_unique')
      .on(t.reporterUserId, t.targetType, t.targetId)
      .where(sql`${t.status} in ('OPEN', 'IN_REVIEW')`),
    index('reports_target_idx').on(t.targetType, t.targetId),
    index('reports_open_idx')
      .on(t.id)
      .where(sql`${t.status} in ('OPEN', 'IN_REVIEW')`),
    check('reports_target_type_check', oneOf(t.targetType, REPORT_TARGETS)),
    check('reports_reason_check', oneOf(t.reason, REPORT_REASONS)),
    check('reports_status_check', oneOf(t.status, REPORT_STATUSES)),
    check('reports_details_check', sql`char_length(${t.details}) <= 1000`),
  ],
);

/** Quién decidió qué y por qué. Solo se agregan filas. */
export const moderationActions = pgTable(
  'moderation_actions',
  {
    id: id(),
    actorUserId: uuid()
      .notNull()
      .references(() => users.id),
    reportId: uuid().references(() => reports.id),
    targetType: text({ enum: MODERATION_TARGETS }).notNull(),
    targetId: uuid().notNull(),
    action: text({ enum: MODERATION_ACTIONS }).notNull(),
    reason: text(),
    previousStatus: text().notNull(),
    newStatus: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('moderation_actions_target_idx').on(t.targetType, t.targetId, t.createdAt),
    index('moderation_actions_report_idx').on(t.reportId),
    check('moderation_actions_target_type_check', oneOf(t.targetType, MODERATION_TARGETS)),
    check('moderation_actions_action_check', oneOf(t.action, MODERATION_ACTIONS)),
    check(
      'moderation_actions_reason_check',
      sql`${t.action} = 'APPROVE' or ${t.reason} is not null`,
    ),
  ],
);
