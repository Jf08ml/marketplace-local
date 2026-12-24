import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import {
  listSearchTermsSchema,
  reviewSearchTermSchema,
  searchTermListSchema,
  type ReviewSearchTermInput,
} from '@marketplace/contracts';
import { ApiResult, ZodBody, ZodQuery } from '../../common/openapi.js';
import { Authenticated, CurrentSession, type AuthSession } from '../auth/index.js';
import { SearchTermsService } from './search-terms.service.js';

/** Búsquedas sin resultados (RF-ANA-02). */
@Controller('v1/admin/search-terms')
export class SearchTermsController {
  constructor(private readonly terms: SearchTermsService) {}

  @Get()
  @Authenticated('platform')
  @ApiResult(200, searchTermListSchema, 400, 401, 403)
  list(
    @CurrentSession() { userId }: AuthSession,
    @ZodQuery(listSearchTermsSchema) { reviewed }: { reviewed: boolean },
  ) {
    return this.terms.list(userId, reviewed);
  }

  /** El término va en el cuerpo: lo que alguien buscó no debe quedar en los registros. */
  @Post('review')
  @HttpCode(204)
  @Authenticated('platform')
  @ApiResult(204, null, 400, 401, 403, 404)
  async review(
    @CurrentSession() { userId }: AuthSession,
    @ZodBody(reviewSearchTermSchema) body: ReviewSearchTermInput,
  ) {
    await this.terms.review(userId, body);
  }
}
