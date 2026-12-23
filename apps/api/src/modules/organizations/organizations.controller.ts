import { Controller, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import {
  createOrganizationSchema,
  legalInfoSchema,
  memberListSchema,
  organizationListSchema,
  organizationSchema,
  saveLegalInfoSchema,
  updateMemberSchema,
  type CreateOrganizationInput,
  type Organization,
  type SaveLegalInfoInput,
} from '@marketplace/contracts';
import type { z } from 'zod';
import { ApiResult, ZodBody } from '../../common/openapi.js';
import { UuidPipe } from '../../common/uuid.pipe.js';
import { Authenticated, CurrentSession, type AuthSession } from '../auth/index.js';
import { CurrentOrganization, OrganizationAccess } from './organization.guard.js';
import { OrganizationsService } from './organizations.service.js';

@Controller('v1/orgs')
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get()
  @Authenticated()
  @ApiResult(200, organizationListSchema, 401)
  list(@CurrentSession() session: AuthSession) {
    return this.organizations.listOwn(session.userId);
  }

  @Post()
  @Authenticated()
  @ApiResult(201, organizationSchema, 400, 401, 409, 429)
  create(
    @CurrentSession() session: AuthSession,
    @ZodBody(createOrganizationSchema) body: CreateOrganizationInput,
  ) {
    return this.organizations.create(session.userId, body);
  }

  @Get(':orgId')
  @OrganizationAccess()
  @ApiResult(200, organizationSchema, 401, 404)
  get(@CurrentOrganization() organization: Organization) {
    return organization;
  }

  @Get(':orgId/legal-info')
  @OrganizationAccess('org.manage')
  @ApiResult(200, legalInfoSchema, 401, 403, 404)
  legalInfo(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() organization: Organization,
  ) {
    return this.organizations.legalInfo(session.userId, organization.id);
  }

  /** La primera vez también acepta una organización preparada por la plataforma. */
  @Put(':orgId/legal-info')
  @OrganizationAccess('org.manage')
  @ApiResult(200, legalInfoSchema, 400, 401, 403, 404, 409, 429)
  saveLegalInfo(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() organization: Organization,
    @ZodBody(saveLegalInfoSchema) body: SaveLegalInfoInput,
  ) {
    return this.organizations.saveLegalInfo(session.userId, organization.id, body);
  }

  @Get(':orgId/members')
  @OrganizationAccess()
  @ApiResult(200, memberListSchema, 401, 404)
  members(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() organization: Organization,
  ) {
    return this.organizations.listMembers(session.userId, organization.id);
  }

  @Post(':orgId/leave')
  @HttpCode(204)
  @OrganizationAccess()
  @ApiResult(204, null, 401, 404, 409)
  async leave(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() organization: Organization,
  ) {
    await this.organizations.leave(session.userId, organization.id);
  }

  @Patch(':orgId/members/:memberId')
  @HttpCode(204)
  @OrganizationAccess('members.manage')
  @ApiResult(204, null, 400, 401, 403, 404, 409)
  async updateMember(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() organization: Organization,
    @Param('memberId', UuidPipe) memberId: string,
    @ZodBody(updateMemberSchema) body: z.infer<typeof updateMemberSchema>,
  ) {
    await this.organizations.changeRole(session.userId, organization.id, memberId, body.role);
  }

  @Post(':orgId/members/:memberId/revoke')
  @HttpCode(204)
  @OrganizationAccess('members.manage')
  @ApiResult(204, null, 401, 403, 404, 409)
  async revokeMember(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() organization: Organization,
    @Param('memberId', UuidPipe) memberId: string,
  ) {
    await this.organizations.revokeMember(session.userId, organization.id, memberId);
  }
}
