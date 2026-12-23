import { Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import {
  businessListSchema,
  businessSchema,
  coverageSchema,
  privateBaseSchema,
  saveBranchSchema,
  saveBusinessSchema,
  saveServiceProfileSchema,
  setLogoSchema,
  type Coverage,
  type Organization,
  type PrivateBaseInput,
  type SaveBranchInput,
  type SaveBusinessInput,
  type ServiceProfile,
  type SetLogoInput,
} from '@marketplace/contracts';
import { ApiResult, ZodBody } from '../../common/openapi.js';
import { UuidPipe } from '../../common/uuid.pipe.js';
import { CurrentSession, type AuthSession } from '../auth/index.js';
import { CurrentOrganization, OrganizationAccess } from '../organizations/index.js';
import { BusinessesService } from './businesses.service.js';

const actor = (session: AuthSession, organization: Organization) => ({
  userId: session.userId,
  orgId: organization.id,
});

/** Las escrituras devuelven el negocio completo, para que la pantalla no lo vuelva a pedir. */
@Controller('v1/orgs/:orgId/businesses')
export class BusinessesController {
  constructor(private readonly businesses: BusinessesService) {}

  @Get()
  @OrganizationAccess()
  @ApiResult(200, businessListSchema, 401, 404)
  list(@CurrentSession() session: AuthSession, @CurrentOrganization() org: Organization) {
    return this.businesses.list(actor(session, org));
  }

  @Post()
  @OrganizationAccess('business.manage')
  @ApiResult(201, businessSchema, 400, 401, 403, 404, 429)
  create(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @ZodBody(saveBusinessSchema) body: SaveBusinessInput,
  ) {
    return this.businesses.create(actor(session, org), body);
  }

  @Get(':businessId')
  @OrganizationAccess()
  @ApiResult(200, businessSchema, 401, 404)
  get(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('businessId', UuidPipe) businessId: string,
  ) {
    return this.businesses.get(actor(session, org), businessId);
  }

  @Put(':businessId')
  @OrganizationAccess('business.manage')
  @ApiResult(200, businessSchema, 400, 401, 403, 404, 409)
  update(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('businessId', UuidPipe) businessId: string,
    @ZodBody(saveBusinessSchema) body: SaveBusinessInput,
  ) {
    return this.businesses.update(actor(session, org), businessId, body);
  }

  @Post(':businessId/archive')
  @HttpCode(204)
  @OrganizationAccess('org.manage')
  @ApiResult(204, null, 401, 403, 404, 409)
  async archive(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('businessId', UuidPipe) businessId: string,
  ) {
    await this.businesses.archive(actor(session, org), businessId);
  }

  @Post(':businessId/verification')
  @HttpCode(200)
  @OrganizationAccess('business.manage')
  @ApiResult(200, businessSchema, 401, 403, 404, 409)
  submitVerification(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('businessId', UuidPipe) businessId: string,
  ) {
    return this.businesses.submitVerification(actor(session, org), businessId);
  }

  @Put(':businessId/logo')
  @OrganizationAccess('business.manage')
  @ApiResult(200, businessSchema, 400, 401, 403, 404, 409)
  setLogo(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('businessId', UuidPipe) businessId: string,
    @ZodBody(setLogoSchema) { mediaId }: SetLogoInput,
  ) {
    return this.businesses.setLogo(actor(session, org), businessId, mediaId);
  }

  @Delete(':businessId/logo')
  @OrganizationAccess('business.manage')
  @ApiResult(200, businessSchema, 401, 403, 404, 409)
  deleteLogo(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('businessId', UuidPipe) businessId: string,
  ) {
    return this.businesses.setLogo(actor(session, org), businessId, null);
  }

  @Post(':businessId/branches')
  @OrganizationAccess('business.manage')
  @ApiResult(201, businessSchema, 400, 401, 403, 404, 409, 429)
  createBranch(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('businessId', UuidPipe) businessId: string,
    @ZodBody(saveBranchSchema) body: SaveBranchInput,
  ) {
    return this.businesses.createBranch(actor(session, org), businessId, body);
  }

  @Put(':businessId/branches/:branchId')
  @OrganizationAccess('business.manage')
  @ApiResult(200, businessSchema, 400, 401, 403, 404, 409)
  updateBranch(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('businessId', UuidPipe) businessId: string,
    @Param('branchId', UuidPipe) branchId: string,
    @ZodBody(saveBranchSchema) body: SaveBranchInput,
  ) {
    return this.businesses.updateBranch(actor(session, org), businessId, branchId, body);
  }

  @Put(':businessId/private-base')
  @OrganizationAccess('business.manage')
  @ApiResult(200, businessSchema, 400, 401, 403, 404, 409)
  savePrivateBase(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('businessId', UuidPipe) businessId: string,
    @ZodBody(privateBaseSchema) body: PrivateBaseInput,
  ) {
    return this.businesses.savePrivateBase(actor(session, org), businessId, body);
  }

  @Delete(':businessId/private-base')
  @OrganizationAccess('business.manage')
  @ApiResult(200, businessSchema, 401, 403, 404, 409)
  deletePrivateBase(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('businessId', UuidPipe) businessId: string,
  ) {
    return this.businesses.deletePrivateBase(actor(session, org), businessId);
  }

  @Put(':businessId/service-profile')
  @OrganizationAccess('business.manage')
  @ApiResult(200, businessSchema, 400, 401, 403, 404, 409)
  saveServiceProfile(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('businessId', UuidPipe) businessId: string,
    @ZodBody(saveServiceProfileSchema) body: ServiceProfile,
  ) {
    return this.businesses.saveServiceProfile(actor(session, org), businessId, body);
  }

  @Delete(':businessId/service-profile')
  @OrganizationAccess('business.manage')
  @ApiResult(200, businessSchema, 401, 403, 404, 409)
  deleteServiceProfile(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('businessId', UuidPipe) businessId: string,
  ) {
    return this.businesses.deleteServiceProfile(actor(session, org), businessId);
  }

  @Put(':businessId/coverage')
  @OrganizationAccess('business.manage')
  @ApiResult(200, businessSchema, 400, 401, 403, 404, 409)
  saveCoverage(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('businessId', UuidPipe) businessId: string,
    @ZodBody(coverageSchema) body: Coverage,
  ) {
    return this.businesses.saveCoverage(actor(session, org), businessId, body);
  }

  @Delete(':businessId/coverage')
  @OrganizationAccess('business.manage')
  @ApiResult(200, businessSchema, 401, 403, 404, 409)
  deleteCoverage(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('businessId', UuidPipe) businessId: string,
  ) {
    return this.businesses.deleteCoverage(actor(session, org), businessId);
  }
}
