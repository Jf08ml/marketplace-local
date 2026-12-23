import { Injectable } from '@nestjs/common';
import type {
  CreateOrganizationInput,
  LegalInfo,
  Member,
  Organization,
  OrganizationRole,
  OrganizationSummary,
} from '@marketplace/contracts';
import { eq, sql } from 'drizzle-orm';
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

  /** Contexto de panel: sin membresía activa no hay fila. */
  async findCurrent(tx: Transaction, userId: string): Promise<Organization | undefined> {
    const [row] = await tx
      .select({
        ...summary,
        listingLimit: organizations.listingLimit,
        permissions: sql<Organization['permissions']>`array(
          select p.code from role_permissions rp join permissions p on p.id = rp.permission_id
          where rp.role_id = ${memberships.roleId} order by p.code)`,
      })
      .from(organizations)
      .innerJoin(memberships, eq(memberships.organizationId, organizations.id))
      .innerJoin(roles, eq(roles.id, memberships.roleId))
      .where(eq(memberships.userId, userId));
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
