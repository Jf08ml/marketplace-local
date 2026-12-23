import { Controller, Get, Header } from '@nestjs/common';
import { serviceTypeListSchema } from '@marketplace/contracts';
import { asc, eq } from 'drizzle-orm';
import { ApiResult, PUBLIC_CACHE } from '../../common/openapi.js';
import { DatabaseService } from '../../database/database.service.js';
import { publicCategories, publicServiceTypes } from '../../database/public-views.js';

@Controller('v1/public/service-types')
export class ServiceTypesController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  @Header('Cache-Control', PUBLIC_CACHE)
  @ApiResult(200, serviceTypeListSchema)
  async list() {
    const { id, categoryId, name, slug, sortOrder } = publicServiceTypes;
    const items = await this.db.asPublic((tx) =>
      tx
        .select({ id, categoryId, name, slug })
        .from(publicServiceTypes)
        .innerJoin(publicCategories, eq(publicCategories.id, categoryId))
        .orderBy(asc(publicCategories.sortOrder), asc(sortOrder), asc(name)),
    );
    return { items };
  }
}
