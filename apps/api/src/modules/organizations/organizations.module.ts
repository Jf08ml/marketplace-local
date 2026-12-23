import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/index.js';
import {
  InvitationsController,
  OrganizationInvitationsController,
} from './invitations.controller.js';
import { InvitationsRepository } from './invitations.repository.js';
import { InvitationsService } from './invitations.service.js';
import { AdminOrganizationsController } from './admin-organizations.controller.js';
import { AdminOrganizationsRepository } from './admin-organizations.repository.js';
import { AdminOrganizationsService } from './admin-organizations.service.js';
import { OrganizationGuard } from './organization.guard.js';
import { OrganizationsController } from './organizations.controller.js';
import { OrganizationsRepository } from './organizations.repository.js';
import { OrganizationsService } from './organizations.service.js';

@Module({
  imports: [AuthModule],
  controllers: [
    OrganizationsController,
    OrganizationInvitationsController,
    InvitationsController,
    AdminOrganizationsController,
  ],
  providers: [
    OrganizationsService,
    OrganizationsRepository,
    OrganizationGuard,
    InvitationsService,
    InvitationsRepository,
    AdminOrganizationsService,
    AdminOrganizationsRepository,
  ],
  // AuthModule se reexporta: @OrganizationAccess también necesita SessionGuard.
  exports: [AuthModule, OrganizationsService, OrganizationGuard],
})
export class OrganizationsModule {}
