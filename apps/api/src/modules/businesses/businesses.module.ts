import { Module } from '@nestjs/common';
import { StorageModule } from '../media/index.js';
import { OrganizationsModule } from '../organizations/index.js';
import { BusinessesController } from './businesses.controller.js';
import { BusinessesRepository } from './businesses.repository.js';
import { BusinessesService } from './businesses.service.js';
import { ServicesRepository } from './services.repository.js';

@Module({
  imports: [OrganizationsModule, StorageModule],
  controllers: [BusinessesController],
  providers: [BusinessesService, BusinessesRepository, ServicesRepository],
  exports: [BusinessesService],
})
export class BusinessesModule {}
