import { Module } from '@nestjs/common';
import { StorageModule } from '../media/index.js';
import { OrganizationsModule } from '../organizations/index.js';
import { CategoriesController } from './categories.controller.js';
import { ListingsController } from './listings.controller.js';
import { ListingsRepository } from './listings.repository.js';
import { ListingsService } from './listings.service.js';
import { ServiceTypesController } from './service-types.controller.js';

@Module({
  imports: [OrganizationsModule, StorageModule],
  controllers: [CategoriesController, ServiceTypesController, ListingsController],
  providers: [ListingsService, ListingsRepository],
  exports: [ListingsService],
})
export class CatalogModule {}
