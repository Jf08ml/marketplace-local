import { Injectable } from '@nestjs/common';
import type {
  CreateInvitationInput,
  Invitation,
  InvitationPreview,
  OrganizationRole,
  ReceivedInvitation,
} from '@marketplace/contracts';
import { asc, eq, sql } from 'drizzle-orm';
import type { Transaction } from '../../database/database.service.js';
import { membershipInvitations, roles } from '../../database/schema/index.js';

@Injectable()
export class InvitationsRepository {
  /** Contexto de panel: RLS deja solo las de la organización, y solo a quien administra el equipo. */
  async listPending(tx: Transaction): Promise<Invitation[]> {
    const rows = await tx
      .select({
        id: membershipInvitations.id,
        email: membershipInvitations.email,
        role: sql<OrganizationRole>`${roles.code}`,
        expiresAt: membershipInvitations.expiresAt,
        expired: sql<boolean>`${membershipInvitations.expiresAt} <= now()`,
      })
      .from(membershipInvitations)
      .innerJoin(roles, eq(roles.id, membershipInvitations.roleId))
      .where(eq(membershipInvitations.status, 'PENDING'))
      .orderBy(asc(membershipInvitations.createdAt), asc(membershipInvitations.id));
    return rows.map((row) => ({ ...row, expiresAt: row.expiresAt.toISOString() }));
  }

  async create(tx: Transaction, { email, role }: CreateInvitationInput, tokenHash: string) {
    await tx.execute(sql`select app.invite_member(${email}, ${role}, ${tokenHash})`);
  }

  async revoke(tx: Transaction, invitationId: string) {
    await tx.execute(sql`select app.revoke_invitation(${invitationId})`);
  }

  /** Contexto público. */
  async findByToken(tx: Transaction, tokenHash: string): Promise<InvitationPreview | undefined> {
    const { rows } = await tx.execute<InvitationPreview & Record<string, unknown>>(sql`
      select id, organization_name as "organizationName", role, email
      from pub.find_invitation(${tokenHash})`);
    return rows[0];
  }

  /** Contexto de cuenta. */
  async listReceived(tx: Transaction): Promise<ReceivedInvitation[]> {
    const { rows } = await tx.execute<ReceivedInvitation & Record<string, unknown>>(sql`
      select id, organization_name as "organizationName", role from app.received_invitations()`);
    return rows;
  }

  async accept(tx: Transaction, invitationId: string): Promise<string> {
    const { rows } = await tx.execute<{ id: string }>(
      sql`select app.accept_invitation(${invitationId}) as id`,
    );
    return rows[0]!.id;
  }
}
