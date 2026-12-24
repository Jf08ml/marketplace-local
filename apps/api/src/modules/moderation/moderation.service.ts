import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  ListingDecision,
  ListingReview,
  ListingReviewList,
  Verification,
  VerificationDecision,
  VerificationResult,
  VerificationSummary,
} from '@marketplace/contracts';
import { translateDatabaseError } from '../../common/database-error.js';
import { ENV, type Env } from '../../config/env.js';
import { DatabaseService, type Transaction } from '../../database/database.service.js';
import { BusinessesService } from '../businesses/index.js';
import { ListingsService } from '../catalog/index.js';
import { Mailer } from '../mail/index.js';
import { MODERATION_ERRORS } from './moderation-errors.js';
import { ModerationRepository } from './moderation.repository.js';
import { notifyOwners } from './notify-owners.js';
import { verificationMail } from './verification-mail.js';

@Injectable()
export class ModerationService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repository: ModerationRepository,
    private readonly businesses: BusinessesService,
    private readonly listings: ListingsService,
    private readonly mailer: Mailer,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async listVerifications(userId: string): Promise<{ items: VerificationSummary[] }> {
    const rows = await this.run(userId, (tx) => this.repository.listVerifications(tx));
    return {
      items: rows.map(({ id, status, submittedAt, business, organization }) => ({
        id,
        status,
        submittedAt: submittedAt.toISOString(),
        business,
        organization,
      })),
    };
  }

  getVerification(userId: string, id: string): Promise<Verification> {
    return this.run(userId, async (tx) => {
      const row = await this.repository.findVerification(tx, id);
      if (!row) throw new NotFoundException(MODERATION_ERRORS.VERIFICATION_NOT_FOUND);
      return {
        ...row,
        submittedAt: row.submittedAt.toISOString(),
        business: await this.businesses.getForPlatform(tx, row.business.id),
      };
    });
  }

  async takeVerification(userId: string, id: string) {
    await this.run(userId, (tx) => this.repository.takeVerification(tx, id));
  }

  async decideVerification(
    userId: string,
    id: string,
    input: VerificationDecision,
  ): Promise<VerificationResult> {
    const owners = await this.run(userId, (tx) =>
      this.repository.decideVerification(tx, id, input),
    );
    return notifyOwners(
      this.mailer,
      owners.map(({ email, businessName }) =>
        verificationMail(email, this.env.WEB_ORIGIN, businessName, input),
      ),
    );
  }

  async listListings(userId: string): Promise<ListingReviewList> {
    return this.run(userId, async (tx) => ({
      items: await this.repository.listPending(tx),
      suspended: await this.repository.listSuspended(tx),
    }));
  }

  getListing(userId: string, id: string): Promise<ListingReview> {
    return this.run(userId, async (tx) => {
      const business = await this.repository.findListingBusiness(tx, id);
      if (!business) throw new NotFoundException(MODERATION_ERRORS.LISTING_NOT_FOUND);
      return { listing: await this.listings.getForPlatform(tx, id), business };
    });
  }

  async decideListing(userId: string, id: string, input: ListingDecision) {
    await this.run(userId, (tx) => this.repository.decideListing(tx, id, input));
  }

  private run<T>(userId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.db.asPlatform(userId, work).catch((error: unknown) => {
      throw translateDatabaseError(error, MODERATION_ERRORS);
    });
  }
}
