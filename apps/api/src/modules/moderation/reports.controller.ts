import { Controller, HttpCode, Post } from '@nestjs/common';
import { createReportSchema, type CreateReportInput } from '@marketplace/contracts';
import { ApiResult, ZodBody } from '../../common/openapi.js';
import { Authenticated, CurrentSession, type AuthSession } from '../auth/index.js';
import { ReportsService } from './reports.service.js';

/** Reportar exige cuenta (documento 02, §4). */
@Controller('v1/reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post()
  @HttpCode(204)
  @Authenticated()
  @ApiResult(204, null, 400, 401, 404, 409, 429)
  async create(
    @CurrentSession() { userId }: AuthSession,
    @ZodBody(createReportSchema) body: CreateReportInput,
  ) {
    await this.reports.create(userId, body);
  }
}
