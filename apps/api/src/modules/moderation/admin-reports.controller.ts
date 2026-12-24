import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  moderateSchema,
  moderationHistorySchema,
  reportDecisionSchema,
  reportListSchema,
  reportSchema,
  verificationResultSchema,
  type ModerateInput,
  type ReportDecision,
} from '@marketplace/contracts';
import { ApiResult, ZodBody } from '../../common/openapi.js';
import { UuidPipe } from '../../common/uuid.pipe.js';
import { Authenticated, CurrentSession, type AuthSession } from '../auth/index.js';
import { ReportsService } from './reports.service.js';

/** Bandeja de reportes, suspensión e historial (documento 05, F13). */
@Controller('v1/admin')
export class AdminReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('reports')
  @Authenticated('platform')
  @ApiResult(200, reportListSchema, 401, 403)
  list(@CurrentSession() { userId }: AuthSession) {
    return this.reports.list(userId);
  }

  @Get('reports/:reportId')
  @Authenticated('platform')
  @ApiResult(200, reportSchema, 401, 403, 404)
  get(@CurrentSession() { userId }: AuthSession, @Param('reportId', UuidPipe) id: string) {
    return this.reports.get(userId, id);
  }

  @Post('reports/:reportId/take')
  @HttpCode(204)
  @Authenticated('platform')
  @ApiResult(204, null, 401, 403, 409)
  async take(@CurrentSession() { userId }: AuthSession, @Param('reportId', UuidPipe) id: string) {
    await this.reports.take(userId, id);
  }

  @Post('reports/:reportId/decision')
  @HttpCode(200)
  @Authenticated('platform')
  @ApiResult(200, verificationResultSchema, 400, 401, 403, 404, 409)
  decide(
    @CurrentSession() { userId }: AuthSession,
    @Param('reportId', UuidPipe) id: string,
    @ZodBody(reportDecisionSchema) body: ReportDecision,
  ) {
    return this.reports.decide(userId, id, body);
  }

  @Post('listings/:id/moderation')
  @HttpCode(200)
  @Authenticated('platform')
  @ApiResult(200, verificationResultSchema, 400, 401, 403, 404, 409)
  moderateListing(
    @CurrentSession() { userId }: AuthSession,
    @Param('id', UuidPipe) id: string,
    @ZodBody(moderateSchema) body: ModerateInput,
  ) {
    return this.reports.moderate(userId, 'LISTING', id, body);
  }

  @Post('businesses/:id/moderation')
  @HttpCode(200)
  @Authenticated('platform')
  @ApiResult(200, verificationResultSchema, 400, 401, 403, 404, 409)
  moderateBusiness(
    @CurrentSession() { userId }: AuthSession,
    @Param('id', UuidPipe) id: string,
    @ZodBody(moderateSchema) body: ModerateInput,
  ) {
    return this.reports.moderate(userId, 'BUSINESS', id, body);
  }

  @Post('organizations/:id/moderation')
  @HttpCode(200)
  @Authenticated('platform')
  @ApiResult(200, verificationResultSchema, 400, 401, 403, 404, 409)
  moderateOrganization(
    @CurrentSession() { userId }: AuthSession,
    @Param('id', UuidPipe) id: string,
    @ZodBody(moderateSchema) body: ModerateInput,
  ) {
    return this.reports.moderate(userId, 'ORGANIZATION', id, body);
  }

  /** Lo decidido sobre una publicación. */
  @Get('listings/:id/moderation')
  @Authenticated('platform')
  @ApiResult(200, moderationHistorySchema, 401, 403)
  listingHistory(@CurrentSession() { userId }: AuthSession, @Param('id', UuidPipe) id: string) {
    return this.reports.history(userId, 'LISTING', id);
  }

  /** Lo decidido sobre la organización, sus negocios y sus publicaciones. */
  @Get('organizations/:id/moderation')
  @Authenticated('platform')
  @ApiResult(200, moderationHistorySchema, 401, 403)
  organizationHistory(
    @CurrentSession() { userId }: AuthSession,
    @Param('id', UuidPipe) id: string,
  ) {
    return this.reports.history(userId, 'ORGANIZATION', id);
  }
}
