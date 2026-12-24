import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/index.js';
import { ImportWorkerModule } from './import-validator.js';
import { ImportsController } from './imports.controller.js';
import { ImportsRepository } from './imports.repository.js';
import { ImportsService } from './imports.service.js';

@Module({
  imports: [OrganizationsModule, ImportWorkerModule],
  controllers: [ImportsController],
  providers: [ImportsService, ImportsRepository],
})
export class ImportsModule {}
