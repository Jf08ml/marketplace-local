import { Module } from '@nestjs/common';
import { CategoriesController } from './categories.controller.js';
import { ServiceTypesController } from './service-types.controller.js';

@Module({ controllers: [CategoriesController, ServiceTypesController] })
export class CatalogModule {}
