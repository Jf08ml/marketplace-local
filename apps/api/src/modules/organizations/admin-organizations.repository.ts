import { Injectable } from '@nestjs/common';
import type {
  AdminOrganization,
  AdminOrganizationSummary,
  CreateAssistedOrganizationInput,
  LegalInfo,
  ListingLimitInput,
  OrganizationRole,
} from '@marketplace/contracts';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { Transaction } from '../../database/database.service.js';
import {
  businesses,
  membershipInvitations,
  organizations,
  roles,
} from '../../database/schema/index.js';

const LIST_SIZE = 50;
const summary = {
  id: organizations.id,
  name: organizations.name,
  type: organizations.type,
  status: organizations.status,
  ownerAccepted: sql<boolean>`${organizations.ownerAcceptedAt} is not null`,
};

/** Contexto de plataforma en todas. */
@Injectable()
export class AdminOrganizationsRepository {
  /** Las más nuevas primero. Con más de 50 se busca por nombre. */
  list(tx: Transaction, search?: string): Promise<AdminOrganizationSummary[]> {
    return tx
      .select(summary)
      .from(organizations)
      .where(
        // strpos y no LIKE: «%» y «_» se buscan tal cual.
        search ? sql`strpos(lower(${organizations.name}), lower(${search})) > 0` : undefined,
      )
      .orderBy(desc(organizations.id))
      .limit(LIST_SIZE);
  }

  async find(tx: Transaction, id: string): Promise<AdminOrganization | undefined> {
    const [organization] = await tx
      .select({
        ...summary,
        listingLimit: organizations.listingLimit,
        hasOwner: sql<boolean>`exists (
          select 1 from memberships m join roles r on r.id = m.role_id
          where m.organization_id = organizations.id and m.status = 'ACTIVE'
            and r.code = 'OWNER')`,
      })
      .from(organizations)
      .where(eq(organizations.id, id));
    if (!organization) return undefined;
    const [invitation] = await tx
      .select({
        email: membershipInvitations.email,
        role: sql<OrganizationRole>`${roles.code}`,
        expiresAt: membershipInvitations.expiresAt,
        expired: sql<boolean>`${membershipInvitations.expiresAt} <= now()`,
      })
      .from(membershipInvitations)
      .innerJoin(roles, eq(roles.id, membershipInvitations.roleId))
      .where(
        and(
          eq(membershipInvitations.organizationId, id),
          eq(membershipInvitations.status, 'PENDING'),
          eq(roles.code, 'OWNER'),
        ),
      );
    return {
      ...organization,
      businesses: await tx
        .select({
          id: businesses.id,
          name: businesses.name,
          slug: businesses.slug,
          status: businesses.status,
        })
        .from(businesses)
        .where(eq(businesses.organizationId, id))
        .orderBy(asc(businesses.name), asc(businesses.id)),
      ownerInvitation: invitation
        ? { ...invitation, expiresAt: invitation.expiresAt.toISOString() }
        : null,
    };
  }

  async create(tx: Transaction, { name, type }: CreateAssistedOrganizationInput): Promise<string> {
    const { rows } = await tx.execute<{ id: string }>(
      sql`select app.create_assisted_organization(${name}, ${type}) as id`,
    );
    return rows[0]!.id;
  }

  /** Devuelve el nombre de la organización, para el correo. */
  async inviteOwner(tx: Transaction, id: string, email: string, tokenHash: string) {
    const { rows } = await tx.execute<{ name: string }>(
      sql`select app.invite_owner(${id}, ${email}, ${tokenHash}) as name`,
    );
    return rows[0]!.name;
  }

  async setListingLimit(tx: Transaction, id: string, { listingLimit, reason }: ListingLimitInput) {
    await tx.execute(sql`select app.set_listing_limit(${id}, ${listingLimit}, ${reason})`);
  }

  async readLegalInfo(tx: Transaction, id: string, reason: string): Promise<LegalInfo> {
    const { rows } = await tx.execute<LegalInfo & Record<string, unknown>>(sql`
      select legal_name as "legalName", document_type as "documentType",
        document_number as "documentNumber", notification_address as "notificationAddress", phone,
        jsonb_build_object('id', city_id, 'name', city, 'department', department)
          as "notificationCity"
      from app.read_legal_info(${id}, ${reason})`);
    return rows[0]!;
  }
}
