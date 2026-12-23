import { Injectable } from '@nestjs/common';
import type {
  CreateOrganizationInput,
  LegalInfo,
  Member,
  Organization,
  OrganizationRole,
  OrganizationSummary,
  SaveLegalInfoInput,
} from '@marketplace/contracts';
import { and, eq, sql } from 'drizzle-orm';
import type { Transaction } from '../../database/database.service.js';
import {
  cities,
  departments,
  memberships,
  organizationLegalInfo,
  organizations,
  roles,
} from '../../database/schema/index.js';

const summary = {
  id: organizations.id,
  name: organizations.name,
  type: organizations.type,
  status: organizations.status,
  role: sql<OrganizationRole>`${roles.code}`,
};

/** Consultas sin filtro de organización a propósito donde RLS ya limita las filas. */
@Injectable()
export class OrganizationsRepository {
  /** Contexto de cuenta: RLS deja solo las membresías propias. */
  listOwn(tx: Transaction): Promise<OrganizationSummary[]> {
    return tx
      .select(summary)
      .from(organizations)
      .innerJoin(memberships, eq(memberships.organizationId, organizations.id))
      .innerJoin(roles, eq(roles.id, memberships.roleId))
      .where(eq(memberships.status, 'ACTIVE'))
      .orderBy(organizations.name, organizations.id);
  }

  /** Contexto de panel: RLS deja solo la activa. Sin membresía es una carga asistida. */
  async findCurrent(tx: Transaction, userId: string): Promise<Organization | undefined> {
    const [row] = await tx
      .select({
        ...summary,
        role: sql<OrganizationRole | null>`${roles.code}`,
        ownerAccepted: sql<boolean>`${organizations.ownerAcceptedAt} is not null`,
        listingLimit: organizations.listingLimit,
        permissions: sql<Organization['permissions']>`array(
          select p.code from permissions p where app.has_permission(p.code) order by p.code)`,
      })
      .from(organizations)
      .leftJoin(
        memberships,
        and(
          eq(memberships.organizationId, organizations.id),
          eq(memberships.userId, userId),
          eq(memberships.status, 'ACTIVE'),
        ),
      )
      .leftJoin(roles, eq(roles.id, memberships.roleId));
    return row;
  }

  async create(tx: Transaction, { name, type, legalInfo }: CreateOrganizationInput) {
    const { rows } = await tx.execute<{ id: string }>(sql`select app.create_organization(
      ${name}, ${type}, ${legalInfo.legalName}, ${legalInfo.documentType},
      ${legalInfo.documentNumber}, ${legalInfo.notificationAddress}, ${legalInfo.notificationCityId},
      ${legalInfo.phone}) as id`);
    return rows[0]!.id;
  }

  async findLegalInfo(tx: Transaction): Promise<LegalInfo | undefined> {
    const [row] = await tx
      .select({
        legalName: organizationLegalInfo.legalName,
        documentType: organizationLegalInfo.documentType,
        documentNumber: organizationLegalInfo.documentNumber,
        notificationAddress: organizationLegalInfo.notificationAddress,
        phone: organizationLegalInfo.phone,
        notificationCity: { id: cities.id, name: cities.name, department: departments.name },
      })
      .from(organizationLegalInfo)
      .innerJoin(cities, eq(cities.id, organizationLegalInfo.notificationCityId))
      .innerJoin(departments, eq(departments.id, cities.departmentId));
    return row;
  }

  async saveLegalInfo(tx: Transaction, legal: SaveLegalInfoInput) {
    await tx.execute(sql`select app.save_legal_info(${legal.legalName}, ${legal.documentType},
      ${legal.documentNumber}, ${legal.notificationAddress}, ${legal.notificationCityId},
      ${legal.phone})`);
  }

  async listMembers(tx: Transaction): Promise<Member[]> {
    const { rows } = await tx.execute<Member & Record<string, unknown>>(sql`
      select id, user_id as "userId", full_name as "fullName", email, role, status
      from app.organization_members()`);
    return rows;
  }

  async changeRole(tx: Transaction, memberId: string, role: OrganizationRole): Promise<void> {
    await tx.execute(sql`select app.change_member_role(${memberId}, ${role})`);
  }

  async leave(tx: Transaction): Promise<void> {
    await tx.execute(sql`select app.leave_organization()`);
  }

  async revokeMember(tx: Transaction, memberId: string): Promise<void> {
    await tx.execute(sql`select app.revoke_member(${memberId})`);
  }
}
