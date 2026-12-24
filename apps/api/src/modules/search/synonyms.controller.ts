import { Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  createSynonymSchema,
  synonymListSchema,
  type CreateSynonymInput,
} from '@marketplace/contracts';
import { ApiResult, ZodBody } from '../../common/openapi.js';
import { UuidPipe } from '../../common/uuid.pipe.js';
import { Authenticated, CurrentSession, type AuthSession } from '../auth/index.js';
import { SynonymsService } from './synonyms.service.js';

/** Los administra la plataforma. Un cambio vale desde la siguiente búsqueda. */
@Controller('v1/admin/synonyms')
export class SynonymsController {
  constructor(private readonly synonyms: SynonymsService) {}

  @Get()
  @Authenticated('platform')
  @ApiResult(200, synonymListSchema, 401, 403)
  async list(@CurrentSession() { userId }: AuthSession) {
    return { items: await this.synonyms.list(userId) };
  }

  @Post()
  @HttpCode(204)
  @Authenticated('platform')
  @ApiResult(204, null, 400, 401, 403, 409)
  async add(
    @CurrentSession() { userId }: AuthSession,
    @ZodBody(createSynonymSchema) body: CreateSynonymInput,
  ) {
    await this.synonyms.add(userId, body);
  }

  @Delete(':synonymId')
  @HttpCode(204)
  @Authenticated('platform')
  @ApiResult(204, null, 401, 403, 404)
  async remove(
    @CurrentSession() { userId }: AuthSession,
    @Param('synonymId', UuidPipe) synonymId: string,
  ) {
    await this.synonyms.remove(userId, synonymId);
  }
}
