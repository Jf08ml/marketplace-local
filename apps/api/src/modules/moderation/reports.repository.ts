import { Injectable } from '@nestjs/common';
import type {
  CreateReportInput,
  ModerateInput,
  ModerationTarget,
  ReportDecision,
} from '@marketplace/contracts';
import { and, asc, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import type { Transaction } from '../../database/database.service.js';
import {
  businesses,
  listings,
  moderationActions,
  organizations,
  reports,
} from '../../database/schema/index.js';

const LIST_SIZE = 100;
const columns = {
  id: reports.id,
  status: reports.status,
  reason: reports.reason,
  details: reports.details,
  createdAt: reports.createdAt,
  targetType: reports.targetType,
  targetId: reports.targetId,
  listing: {
    id: listings.id,
    title: listings.title,
    slug: listings.slug,
    status: listings.status,
  },
  business: {
    id: businesses.id,
    name: businesses.name,
    slug: businesses.slug,
    status: businesses.status,
  },
  organization: { id: organizations.id, name: organizations.name },
};
/** A quién avisar. */
type Owner = { email: string; name: string };

@Injectable()
export class ReportsRepository {
  /** Contexto de cuenta. */
  async create(tx: Transaction, { type, slug, reason, details }: CreateReportInput) {
    await tx.execute(sql`select app.create_report(${type}, ${slug}, ${reason}, ${details})`);
  }

  // El resto, en contexto de plataforma.

  /** Los que esperan decisión, por orden de llegada. */
  listOpen(tx: Transaction) {
    return this.reports(tx)
      .where(inArray(reports.status, ['OPEN', 'IN_REVIEW']))
      .orderBy(asc(reports.id))
      .limit(LIST_SIZE);
  }

  async find(tx: Transaction, id: string) {
    const [report] = await this.reports(tx).where(eq(reports.id, id));
    return report;
  }

  listOthers(
    tx: Transaction,
    report: { id: string; targetType: 'LISTING' | 'BUSINESS'; targetId: string },
  ) {
    const { id, status, reason, details, createdAt } = reports;
    return tx
      .select({ id, status, reason, details, createdAt })
      .from(reports)
      .where(
        and(
          eq(reports.targetType, report.targetType),
          eq(reports.targetId, report.targetId),
          ne(reports.id, report.id),
        ),
      )
      .orderBy(desc(reports.id))
      .limit(20);
  }

  async take(tx: Transaction, id: string) {
    await tx.execute(sql`select app.take_report(${id})`);
  }

  async decide(tx: Transaction, id: string, input: ReportDecision): Promise<Owner[]> {
    const target = input.decision === 'SUSPEND' ? input.target : null;
    const { rows } = await tx.execute<Owner>(
      sql`select email, name from app.decide_report(${id}, ${target}, ${input.reason})`,
    );
    return rows;
  }

  async moderate(
    tx: Transaction,
    type: ModerationTarget,
    id: string,
    { action, reason }: ModerateInput,
  ): Promise<Owner[]> {
    const { rows } = await tx.execute<Owner>(
      sql`select email, name from app.moderate(${type}, ${id}, ${action}, ${reason})`,
    );
    return rows;
  }

  /** De una organización incluye lo decidido sobre sus negocios y publicaciones. */
  history(tx: Transaction, userId: string, type: 'LISTING' | 'ORGANIZATION', id: string) {
    const { targetType, targetId } = moderationActions;
    const on = (kind: ModerationTarget) => eq(targetType, kind);
    return tx
      .select({
        id: moderationActions.id,
        action: moderationActions.action,
        type: targetType,
        name: sql<string>`coalesce(${listings.title}, ${businesses.name}, ${organizations.name})`,
        reason: moderationActions.reason,
        createdAt: moderationActions.createdAt,
        own: sql<boolean>`${moderationActions.actorUserId} = ${userId}`,
      })
      .from(moderationActions)
      .leftJoin(listings, and(on('LISTING'), eq(listings.id, targetId)))
      .leftJoin(businesses, and(on('BUSINESS'), eq(businesses.id, targetId)))
      .leftJoin(organizations, and(on('ORGANIZATION'), eq(organizations.id, targetId)))
      .where(
        type === 'LISTING'
          ? and(on('LISTING'), eq(targetId, id))
          : or(
              eq(organizations.id, id),
              eq(businesses.organizationId, id),
              eq(listings.organizationId, id),
            ),
      )
      .orderBy(desc(moderationActions.createdAt), desc(moderationActions.id))
      .limit(LIST_SIZE);
  }

  /** Una publicación reportada trae su negocio. */
  private reports(tx: Transaction) {
    return tx
      .select(columns)
      .from(reports)
      .leftJoin(listings, and(eq(reports.targetType, 'LISTING'), eq(listings.id, reports.targetId)))
      .innerJoin(
        businesses,
        eq(businesses.id, sql`coalesce(${listings.businessId}, ${reports.targetId})`),
      )
      .innerJoin(organizations, eq(organizations.id, businesses.organizationId))
      .$dynamic();
  }
}
