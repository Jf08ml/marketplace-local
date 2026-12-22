import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/index.js';
import { OrganizationGuard } from './organization.guard.js';
import { OrganizationsController } from './organizations.controller.js';
import { OrganizationsRepository } from './organizations.repository.js';
import { OrganizationsService } from './organizations.service.js';

@Module({
  imports: [AuthModule],
  controllers: [OrganizationsController],
  providers: [OrganizationsService, OrganizationsRepository, OrganizationGuard],
  // AuthModule se reexporta: @OrganizationAccess también necesita SessionGuard.
  exports: [AuthModule, OrganizationsService, OrganizationGuard],
})
export class OrganizationsModule {}
