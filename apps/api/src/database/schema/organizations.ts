import {
  INVITATION_STATUSES,
  LEGAL_DOCUMENT_TYPES,
  MEMBERSHIP_STATUSES,
  ORGANIZATION_STATUSES,
  ORGANIZATION_TYPES,
} from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, id, instant, oneOf, updatedAt } from './columns.js';
import { users } from './identity.js';
import { cities } from './territory.js';

export const organizations = pgTable(
  'organizations',
  {
    id: id(),
    name: text().notNull(),
    type: text({ enum: ORGANIZATION_TYPES }).notNull(),
    status: text({ enum: ORGANIZATION_STATUSES }).notNull().default('ACTIVE'),
    listingLimit: integer().notNull().default(10),
    ownerAcceptedAt: instant(),
    programCode: text(),
    programStartedAt: instant(),
    programEndsAt: instant(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    createdBy: uuid().references(() => users.id),
    updatedBy: uuid().references(() => users.id),
  },
  (t) => [
    check('organizations_type_check', oneOf(t.type, ORGANIZATION_TYPES)),
    check('organizations_status_check', oneOf(t.status, ORGANIZATION_STATUSES)),
    check('organizations_listing_limit_check', sql`${t.listingLimit} >= 0`),
    check(
      'organizations_program_check',
      sql`(${t.programCode} is null and ${t.programStartedAt} is null and ${t.programEndsAt} is null)
        or (${t.programCode} is not null and ${t.programCode} = 'FOUNDER'
          and ${t.programStartedAt} is not null and ${t.programEndsAt} is not null
          and ${t.programEndsAt} > ${t.programStartedAt})`,
    ),
  ],
);

/** Registro mínimo del artículo 53 de la Ley 1480. */
export const organizationLegalInfo = pgTable(
  'organization_legal_info',
  {
    organizationId: uuid()
      .primaryKey()
      .references(() => organizations.id),
    legalName: text().notNull(),
    documentType: text({ enum: LEGAL_DOCUMENT_TYPES }).notNull(),
    documentNumber: text().notNull(),
    notificationAddress: text().notNull(),
    notificationCityId: uuid()
      .notNull()
      .references(() => cities.id),
    phone: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('organization_legal_info_document_unique').on(t.documentType, t.documentNumber),
    check('organization_legal_info_type_check', oneOf(t.documentType, LEGAL_DOCUMENT_TYPES)),
    // Ya normalizado: sin puntos, espacios ni guiones, para que la unicidad sea real.
    check('organization_legal_info_number_check', sql`${t.documentNumber} ~ '^[A-Z0-9]{5,20}$'`),
    check('organization_legal_info_phone_check', sql`${t.phone} ~ '^\\+[1-9][0-9]{7,14}$'`),
  ],
);

export const roles = pgTable('roles', {
  id: id(),
  code: text().notNull().unique(),
  name: text().notNull(),
  createdAt: createdAt(),
});

export const permissions = pgTable('permissions', {
  id: id(),
  code: text().notNull().unique(),
  description: text().notNull(),
  createdAt: createdAt(),
});

export const rolePermissions = pgTable(
  'role_permissions',
  {
    roleId: uuid()
      .notNull()
      .references(() => roles.id),
    permissionId: uuid()
      .notNull()
      .references(() => permissions.id),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permissionId] })],
);

export const memberships = pgTable(
  'memberships',
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organizations.id),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    roleId: uuid()
      .notNull()
      .references(() => roles.id),
    status: text({ enum: MEMBERSHIP_STATUSES }).notNull().default('ACTIVE'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    createdBy: uuid().references(() => users.id),
    updatedBy: uuid().references(() => users.id),
  },
  (t) => [
    unique('memberships_organization_user_unique').on(t.organizationId, t.userId),
    index('memberships_user_status_idx').on(t.userId, t.status),
    check('memberships_status_check', oneOf(t.status, MEMBERSHIP_STATUSES)),
  ],
);

/** El enlace viaja por correo; aquí solo queda su huella. */
export const membershipInvitations = pgTable(
  'membership_invitations',
  {
    id: id(),
    organizationId: uuid()
      .notNull()
      .references(() => organizations.id),
    email: text().notNull(),
    roleId: uuid()
      .notNull()
      .references(() => roles.id),
    tokenHash: text().notNull().unique('membership_invitations_token_hash_unique'),
    status: text({ enum: INVITATION_STATUSES }).notNull().default('PENDING'),
    expiresAt: instant().notNull(),
    invitedBy: uuid()
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('membership_invitations_pending_unique')
      .on(t.organizationId, sql`lower(${t.email})`)
      .where(sql`${t.status} = 'PENDING'`),
    index('membership_invitations_email_idx')
      .on(sql`lower(${t.email})`)
      .where(sql`${t.status} = 'PENDING'`),
    check('membership_invitations_status_check', oneOf(t.status, INVITATION_STATUSES)),
  ],
);
