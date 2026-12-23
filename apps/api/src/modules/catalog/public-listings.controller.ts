import { Controller, Get, Header, NotFoundException, Param } from '@nestjs/common';
import {
  listPublicListingsSchema,
  publicListingListSchema,
  publicListingSchema,
  publicPagesSchema,
  type ListPublicListingsInput,
} from '@marketplace/contracts';
import { ApiResult, PUBLIC_CACHE, ZodQuery } from '../../common/openapi.js';
import { PublicListingsService } from './public-listings.service.js';

/** Sin caché: una publicación pausada o suspendida deja de verse de inmediato (CA-01). */
@Controller('v1/public')
export class PublicListingsController {
  constructor(private readonly listings: PublicListingsService) {}

  @Get('listings')
  @Header('Cache-Control', 'no-store')
  @ApiResult(200, publicListingListSchema, 400)
  list(@ZodQuery(listPublicListingsSchema) query: ListPublicListingsInput) {
    return this.listings.list(query);
  }

  @Get('listings/:slug')
  @Header('Cache-Control', 'no-store')
  @ApiResult(200, publicListingSchema, 404)
  async get(@Param('slug') slug: string) {
    const listing = await this.listings.find(slug);
    if (!listing) throw new NotFoundException('No encontramos la publicación.');
    return listing;
  }

  /** Para el mapa del sitio. */
  @Get('pages')
  @Header('Cache-Control', PUBLIC_CACHE)
  @ApiResult(200, publicPagesSchema)
  pages() {
    return this.listings.pages();
  }
}
