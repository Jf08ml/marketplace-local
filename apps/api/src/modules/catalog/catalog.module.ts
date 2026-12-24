import { Module } from '@nestjs/common';
import { BusinessesModule } from '../businesses/index.js';
import { StorageModule } from '../media/index.js';
import { OrganizationsModule } from '../organizations/index.js';
import { CategoriesController } from './categories.controller.js';
import { ListingsController } from './listings.controller.js';
import { ListingsRepository } from './listings.repository.js';
import { ListingsService } from './listings.service.js';
import { PublicListingsController } from './public-listings.controller.js';
import { PublicListingsService } from './public-listings.service.js';
import { ServiceTypesController } from './service-types.controller.js';

@Module({
  imports: [BusinessesModule, OrganizationsModule, StorageModule],
  controllers: [
    CategoriesController,
    ServiceTypesController,
    ListingsController,
    PublicListingsController,
  ],
  providers: [ListingsService, ListingsRepository, PublicListingsService],
  exports: [ListingsService, PublicListingsService],
})
export class CatalogModule {}
