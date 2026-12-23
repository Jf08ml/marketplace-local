import { JOB_STATUSES } from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  inet,
  jsonb,
  pgTable,
  smallint,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, id, instant, oneOf, updatedAt } from './columns.js';
import { users } from './identity.js';
import { organizations } from './organizations.js';

export const jobs = pgTable(
  'jobs',
  {
    id: id(),
    type: text().notNull(),
    organizationId: uuid().references(() => organizations.id),
    subjectType: text(),
    subjectId: uuid(),
    payload: jsonb().notNull().default({}),
    status: text({ enum: JOB_STATUSES }).notNull().default('QUEUED'),
    idempotencyKey: text(),
    priority: smallint().notNull().default(0),
    attempts: smallint().notNull().default(0),
    maxAttempts: smallint().notNull().default(5),
    runAt: instant().notNull().defaultNow(),
    lockedAt: instant(),
    lockedBy: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('jobs_idempotency_key_unique').on(t.idempotencyKey),
    index('jobs_queue_idx')
      .on(t.priority.desc(), t.runAt)
      .where(sql`${t.status} = 'QUEUED'`),
    check('jobs_status_check', oneOf(t.status, JOB_STATUSES)),
    check('jobs_subject_check', sql`(${t.subjectType} is null) = (${t.subjectId} is null)`),
    check('jobs_attempts_check', sql`${t.attempts} >= 0 and ${t.maxAttempts} > 0`),
  ],
);

/** Un registro por intento fallido, sin datos personales. */
export const jobFailures = pgTable(
  'job_failures',
  {
    id: id(),
    jobId: uuid()
      .notNull()
      .references(() => jobs.id, { onDelete: 'cascade' }),
    attempt: smallint().notNull(),
    errorCode: text().notNull(),
    errorMessage: text(),
    createdAt: createdAt(),
  },
  (t) => [unique('job_failures_job_attempt_unique').on(t.jobId, t.attempt)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: id(),
    actorUserId: uuid().references(() => users.id),
    actorType: text({ enum: ['USER', 'PLATFORM', 'SYSTEM'] }).notNull(),
    organizationId: uuid().references(() => organizations.id),
    action: text().notNull(),
    targetType: text().notNull(),
    targetId: uuid(),
    changes: jsonb().notNull().default({}),
    requestId: text(),
    ipAddress: inet(),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_logs_organization_created_idx').on(t.organizationId, t.createdAt),
    index('audit_logs_target_idx').on(t.targetType, t.targetId),
    check('audit_logs_actor_type_check', oneOf(t.actorType, ['USER', 'PLATFORM', 'SYSTEM'])),
  ],
);
