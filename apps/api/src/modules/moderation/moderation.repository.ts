import { Injectable } from '@nestjs/common';
import type { ListingDecision, VerificationDecision } from '@marketplace/contracts';
import { and, asc, desc, eq, inArray, ne, notInArray, sql } from 'drizzle-orm';
import type { Transaction } from '../../database/database.service.js';
import {
  businesses,
  businessVerifications,
  listings,
  organizations,
} from '../../database/schema/index.js';

const LIST_SIZE = 100;
const business = {
  id: businesses.id,
  name: businesses.name,
  slug: businesses.slug,
  status: businesses.status,
};
const verification = {
  id: businessVerifications.id,
  status: businessVerifications.status,
  submittedAt: businessVerifications.submittedAt,
  message: businessVerifications.messageToBusiness,
  business,
  organization: { id: organizations.id, name: organizations.name },
};

/** Contexto de plataforma en todas. */
@Injectable()
export class ModerationRepository {
  /** Las abiertas, por orden de llegada. */
  listVerifications(tx: Transaction) {
    return this.verifications(tx)
      .where(
        and(
          inArray(businessVerifications.status, ['SUBMITTED', 'IN_REVIEW', 'NEEDS_INFO']),
          // Una suspendida no se puede decidir: vuelve a la bandeja al restaurar el negocio.
          notInArray(businesses.status, ['ARCHIVED', 'SUSPENDED']),
        ),
      )
      .orderBy(asc(businessVerifications.submittedAt), asc(businessVerifications.id))
      .limit(LIST_SIZE);
  }

  async findVerification(tx: Transaction, id: string) {
    const [row] = await this.verifications(tx).where(eq(businessVerifications.id, id));
    return row;
  }

  async takeVerification(tx: Transaction, id: string) {
    await tx.execute(sql`select app.take_verification(${id})`);
  }

  /** Devuelve a quién avisar. */
  async decideVerification(tx: Transaction, id: string, input: VerificationDecision) {
    const [method, checks, message] =
      input.decision === 'APPROVE'
        ? [input.method, JSON.stringify(input.checks), null]
        : [null, null, input.message];
    const { rows } = await tx.execute<{ email: string; businessName: string }>(sql`
      select email, business_name as "businessName"
      from app.decide_verification(${id}, ${input.decision}, ${method}, ${checks}::jsonb,
        ${message})`);
    return rows;
  }

  /** Solo de negocios activos: las demás se resuelven al verificar el negocio. */
  listPending(tx: Transaction) {
    return this.listings(tx)
      .where(and(eq(listings.status, 'PENDING_REVIEW'), eq(businesses.status, 'ACTIVE')))
      .orderBy(asc(listings.updatedAt), asc(listings.id));
  }

  /** Primero las que cambiaron hace poco: quizá el negocio ya las corrigió. */
  listSuspended(tx: Transaction) {
    return this.listings(tx)
      .where(and(eq(listings.status, 'SUSPENDED'), ne(businesses.status, 'ARCHIVED')))
      .orderBy(desc(listings.updatedAt), desc(listings.id));
  }

  async findListingBusiness(tx: Transaction, listingId: string) {
    const [row] = await tx
      .select(business)
      .from(listings)
      .innerJoin(businesses, eq(businesses.id, listings.businessId))
      .where(eq(listings.id, listingId));
    return row;
  }

  async decideListing(tx: Transaction, id: string, input: ListingDecision) {
    const reason = input.decision === 'REJECT' ? input.reason : null;
    await tx.execute(
      sql`select app.review_listing(${id}, ${input.decision === 'APPROVE'}, ${reason})`,
    );
  }

  private listings(tx: Transaction) {
    return tx
      .select({ id: listings.id, title: listings.title, type: listings.listingType, business })
      .from(listings)
      .innerJoin(businesses, eq(businesses.id, listings.businessId))
      .limit(LIST_SIZE)
      .$dynamic();
  }

  private verifications(tx: Transaction) {
    return tx
      .select(verification)
      .from(businessVerifications)
      .innerJoin(businesses, eq(businesses.id, businessVerifications.businessId))
      .innerJoin(organizations, eq(organizations.id, businessVerifications.organizationId))
      .$dynamic();
  }
}
