import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  listingDecisionSchema,
  listingReviewListSchema,
  listingReviewSchema,
  verificationDecisionSchema,
  verificationListSchema,
  verificationResultSchema,
  verificationSchema,
  type ListingDecision,
  type VerificationDecision,
} from '@marketplace/contracts';
import { ApiResult, ZodBody } from '../../common/openapi.js';
import { UuidPipe } from '../../common/uuid.pipe.js';
import { Authenticated, CurrentSession, type AuthSession } from '../auth/index.js';
import { ModerationService } from './moderation.service.js';

/** Bandejas de la plataforma. */
@Controller('v1/admin')
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get('verifications')
  @Authenticated('platform')
  @ApiResult(200, verificationListSchema, 401, 403)
  listVerifications(@CurrentSession() { userId }: AuthSession) {
    return this.moderation.listVerifications(userId);
  }

  @Get('verifications/:verificationId')
  @Authenticated('platform')
  @ApiResult(200, verificationSchema, 401, 403, 404)
  getVerification(
    @CurrentSession() { userId }: AuthSession,
    @Param('verificationId', UuidPipe) id: string,
  ) {
    return this.moderation.getVerification(userId, id);
  }

  @Post('verifications/:verificationId/take')
  @HttpCode(204)
  @Authenticated('platform')
  @ApiResult(204, null, 401, 403, 409)
  async takeVerification(
    @CurrentSession() { userId }: AuthSession,
    @Param('verificationId', UuidPipe) id: string,
  ) {
    await this.moderation.takeVerification(userId, id);
  }

  @Post('verifications/:verificationId/decision')
  @HttpCode(200)
  @Authenticated('platform')
  @ApiResult(200, verificationResultSchema, 400, 401, 403, 409)
  decideVerification(
    @CurrentSession() { userId }: AuthSession,
    @Param('verificationId', UuidPipe) id: string,
    @ZodBody(verificationDecisionSchema) body: VerificationDecision,
  ) {
    return this.moderation.decideVerification(userId, id, body);
  }

  @Get('listings')
  @Authenticated('platform')
  @ApiResult(200, listingReviewListSchema, 401, 403)
  listListings(@CurrentSession() { userId }: AuthSession) {
    return this.moderation.listListings(userId);
  }

  @Get('listings/:listingId')
  @Authenticated('platform')
  @ApiResult(200, listingReviewSchema, 401, 403, 404)
  getListing(@CurrentSession() { userId }: AuthSession, @Param('listingId', UuidPipe) id: string) {
    return this.moderation.getListing(userId, id);
  }

  @Post('listings/:listingId/decision')
  @HttpCode(204)
  @Authenticated('platform')
  @ApiResult(204, null, 400, 401, 403, 409)
  async decideListing(
    @CurrentSession() { userId }: AuthSession,
    @Param('listingId', UuidPipe) id: string,
    @ZodBody(listingDecisionSchema) body: ListingDecision,
  ) {
    await this.moderation.decideListing(userId, id, body);
  }
}
