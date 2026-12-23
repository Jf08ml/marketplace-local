import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/index.js';
import { BusinessesController } from './businesses.controller.js';
import { BusinessesRepository } from './businesses.repository.js';
import { BusinessesService } from './businesses.service.js';

@Module({
  imports: [OrganizationsModule],
  controllers: [BusinessesController],
  providers: [BusinessesService, BusinessesRepository],
})
export class BusinessesModule {}
