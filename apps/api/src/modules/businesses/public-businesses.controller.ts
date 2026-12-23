import { Controller, Get, Header, NotFoundException, Param } from '@nestjs/common';
import { publicBusinessSchema } from '@marketplace/contracts';
import { ApiResult } from '../../common/openapi.js';
import { DatabaseService } from '../../database/database.service.js';
import { PublicBusinessesService } from './public-businesses.service.js';

/** Sin caché: un negocio suspendido deja de verse de inmediato (CA-01). */
@Controller('v1/public/businesses')
export class PublicBusinessesController {
  constructor(
    private readonly db: DatabaseService,
    private readonly businesses: PublicBusinessesService,
  ) {}

  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  @ApiResult(200, publicBusinessSchema, 404)
  async get(@Param('slug') slug: string) {
    const business = await this.db.asPublic((tx) => this.businesses.find(tx, slug));
    if (!business) throw new NotFoundException('No encontramos el negocio.');
    return business;
  }
}
