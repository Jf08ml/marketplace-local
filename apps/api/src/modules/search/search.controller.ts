import { Controller, Get, Header } from '@nestjs/common';
import {
  searchListingsSchema,
  searchResultsSchema,
  type SearchListingsInput,
} from '@marketplace/contracts';
import { ApiResult, ZodQuery } from '../../common/openapi.js';
import { SearchService } from './search.service.js';

/** Sin caché, igual que las publicaciones (CA-01). */
@Controller('v1/public/search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiResult(200, searchResultsSchema, 400)
  find(@ZodQuery(searchListingsSchema) query: SearchListingsInput) {
    return this.search.find(query);
  }
}
