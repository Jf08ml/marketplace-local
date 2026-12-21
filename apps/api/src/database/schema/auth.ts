import {
  CONSENT_ACTIONS,
  CONSENT_DOCUMENT_TYPES,
  VERIFICATION_PURPOSES,
} from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import { bigint, check, index, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, instant, oneOf, updatedAt } from './columns.js';
import { users } from './identity.js';

// Solo app_auth accede a estas tablas. Los tokens se guardan como hash SHA-256.

export const authAccounts = pgTable(
  'auth_accounts',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    provider: text({ enum: ['PASSWORD'] }).notNull(),
    providerAccountId: text().notNull(),
    passwordHash: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('auth_accounts_provider_unique').on(t.provider, t.providerAccountId),
    uniqueIndex('auth_accounts_user_provider_unique').on(t.userId, t.provider),
    check('auth_accounts_provider_check', oneOf(t.provider, ['PASSWORD'])),
    check(
      'auth_accounts_password_check',
      sql`${t.provider} <> 'PASSWORD' or ${t.passwordHash} is not null`,
    ),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    tokenHash: text().notNull(),
    expiresAt: instant().notNull(),
    revokedAt: instant(),
    /** Solo administradores de plataforma: cuándo se comprobó el segundo factor. */
    twoFactorVerifiedAt: instant(),
    userAgent: text(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('sessions_token_hash_unique').on(t.tokenHash),
    index('sessions_user_expires_idx').on(t.userId, t.expiresAt),
    check('sessions_user_agent_check', sql`char_length(${t.userAgent}) <= 300`),
  ],
);

export const verificationTokens = pgTable(
  'verification_tokens',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    purpose: text({ enum: VERIFICATION_PURPOSES }).notNull(),
    tokenHash: text().notNull(),
    expiresAt: instant().notNull(),
    usedAt: instant(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('verification_tokens_token_hash_unique').on(t.tokenHash),
    index('verification_tokens_user_purpose_idx').on(t.userId, t.purpose),
    check('verification_tokens_purpose_check', oneOf(t.purpose, VERIFICATION_PURPOSES)),
  ],
);

export const twoFactorCredentials = pgTable('two_factor_credentials', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id),
  /** AES-256-GCM con AUTH_ENCRYPTION_KEY. */
  secretEncrypted: text().notNull(),
  backupCodesHash: text()
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  /** Último intervalo TOTP aceptado: impide reutilizar un código. */
  lastUsedStep: bigint({ mode: 'number' }),
  enabledAt: instant(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const userConsents = pgTable(
  'user_consents',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    documentType: text({ enum: CONSENT_DOCUMENT_TYPES }).notNull(),
    documentVersion: text().notNull(),
    action: text({ enum: CONSENT_ACTIONS }).notNull(),
    source: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('user_consents_user_document_idx').on(t.userId, t.documentType, t.createdAt.desc()),
    check('user_consents_document_type_check', oneOf(t.documentType, CONSENT_DOCUMENT_TYPES)),
    check('user_consents_action_check', oneOf(t.action, CONSENT_ACTIONS)),
  ],
);
