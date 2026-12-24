import { Controller, Get, Header, HttpCode, Post } from '@nestjs/common';
import {
  nearbyResultsSchema,
  searchListingsSchema,
  searchNearbySchema,
  searchResultsSchema,
  searchSitesResultSchema,
  searchSitesSchema,
  type SearchListingsInput,
  type SearchNearbyInput,
  type SearchSitesInput,
} from '@marketplace/contracts';
import { ApiResult, ZodBody, ZodQuery } from '../../common/openapi.js';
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

  /** Con `POST` para que la ubicación de la persona no viaje en la dirección. */
  @Post('nearby')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiResult(200, nearbyResultsSchema, 400)
  findNearby(@ZodBody(searchNearbySchema) body: SearchNearbyInput) {
    return this.search.findNearby(body);
  }

  /** Puntos del mapa: se piden solo cuando alguien lo abre. */
  @Post('sites')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiResult(200, searchSitesResultSchema, 400)
  sites(@ZodBody(searchSitesSchema) body: SearchSitesInput) {
    return this.search.sites(body);
  }
}
