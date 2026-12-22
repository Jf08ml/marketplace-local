import { Controller, Get, Header, NotFoundException, Param } from '@nestjs/common';
import { cityListSchema, neighborhoodListSchema } from '@marketplace/contracts';
import { and, asc, eq } from 'drizzle-orm';
import { ApiResult, PUBLIC_CACHE } from '../../common/openapi.js';
import { DatabaseService } from '../../database/database.service.js';
import { publicCities, publicNeighborhoods } from '../../database/public-views.js';

@Controller('v1/public/cities')
export class TerritoryController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  @Header('Cache-Control', PUBLIC_CACHE)
  @ApiResult(200, cityListSchema)
  async cities() {
    const items = await this.db.asPublic((tx) =>
      tx.select().from(publicCities).orderBy(asc(publicCities.name), asc(publicCities.department)),
    );
    return { items };
  }

  @Get(':slug/neighborhoods')
  @Header('Cache-Control', PUBLIC_CACHE)
  @ApiResult(200, neighborhoodListSchema, 404)
  async neighborhoods(@Param('slug') slug: string) {
    const items = await this.db.asPublic(async (tx) => {
      const [city] = await tx
        .select({ id: publicCities.id })
        .from(publicCities)
        .where(and(eq(publicCities.slug, slug), eq(publicCities.isActive, true)));
      if (!city) return null;
      const { id, name, slug: neighborhoodSlug, zone } = publicNeighborhoods;
      return tx
        .select({ id, name, slug: neighborhoodSlug, zone })
        .from(publicNeighborhoods)
        .where(eq(publicNeighborhoods.cityId, city.id))
        .orderBy(asc(name), asc(neighborhoodSlug));
    });
    if (!items) throw new NotFoundException('No encontramos la ciudad.');
    return { items };
  }
}
