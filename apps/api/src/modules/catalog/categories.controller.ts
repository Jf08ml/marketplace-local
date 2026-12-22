import { Controller, Get, Header } from '@nestjs/common';
import { categoryListSchema } from '@marketplace/contracts';
import { asc } from 'drizzle-orm';
import { ApiResult, PUBLIC_CACHE } from '../../common/openapi.js';
import { DatabaseService } from '../../database/database.service.js';
import { publicCategories } from '../../database/public-views.js';

@Controller('v1/public/categories')
export class CategoriesController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  @Header('Cache-Control', PUBLIC_CACHE)
  @ApiResult(200, categoryListSchema)
  async list() {
    const { id, parentId, name, slug, allowedListingTypes, sortOrder } = publicCategories;
    const items = await this.db.asPublic((tx) =>
      tx
        .select({ id, parentId, name, slug, allowedListingTypes })
        .from(publicCategories)
        .orderBy(asc(sortOrder), asc(name)),
    );
    return { items };
  }
}
