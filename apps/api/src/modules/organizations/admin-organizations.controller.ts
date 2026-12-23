import { Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import {
  accessReasonSchema,
  adminOrganizationListSchema,
  adminOrganizationSchema,
  createAssistedOrganizationSchema,
  inviteOwnerSchema,
  legalInfoSchema,
  listingLimitSchema,
  searchOrganizationsSchema,
  type CreateAssistedOrganizationInput,
  type ListingLimitInput,
} from '@marketplace/contracts';
import type { z } from 'zod';
import { ApiResult, ZodBody, ZodQuery } from '../../common/openapi.js';
import { UuidPipe } from '../../common/uuid.pipe.js';
import { Authenticated, CurrentSession, type AuthSession } from '../auth/index.js';
import { AdminOrganizationsService } from './admin-organizations.service.js';

/** Organizaciones vistas por la plataforma. Los datos se cargan desde el panel normal. */
@Controller('v1/admin/organizations')
export class AdminOrganizationsController {
  constructor(private readonly organizations: AdminOrganizationsService) {}

  @Get()
  @Authenticated('platform')
  @ApiResult(200, adminOrganizationListSchema, 400, 401, 403)
  list(
    @CurrentSession() { userId }: AuthSession,
    @ZodQuery(searchOrganizationsSchema) { q }: z.infer<typeof searchOrganizationsSchema>,
  ) {
    return this.organizations.list(userId, q);
  }

  @Post()
  @Authenticated('platform')
  @ApiResult(201, adminOrganizationSchema, 400, 401, 403)
  create(
    @CurrentSession() { userId }: AuthSession,
    @ZodBody(createAssistedOrganizationSchema) body: CreateAssistedOrganizationInput,
  ) {
    return this.organizations.create(userId, body);
  }

  @Get(':organizationId')
  @Authenticated('platform')
  @ApiResult(200, adminOrganizationSchema, 401, 403, 404)
  get(
    @CurrentSession() { userId }: AuthSession,
    @Param('organizationId', UuidPipe) organizationId: string,
  ) {
    return this.organizations.get(userId, organizationId);
  }

  /** Repetirla reemplaza el enlace anterior, también con otro correo. */
  @Post(':organizationId/owner-invitation')
  @HttpCode(204)
  @Authenticated('platform')
  @ApiResult(204, null, 400, 401, 403, 404, 409, 429, 503)
  async inviteOwner(
    @CurrentSession() { userId }: AuthSession,
    @Param('organizationId', UuidPipe) organizationId: string,
    @ZodBody(inviteOwnerSchema) { email }: z.infer<typeof inviteOwnerSchema>,
  ) {
    await this.organizations.inviteOwner(userId, organizationId, email);
  }

  @Put(':organizationId/listing-limit')
  @HttpCode(204)
  @Authenticated('platform')
  @ApiResult(204, null, 400, 401, 403, 404)
  async setListingLimit(
    @CurrentSession() { userId }: AuthSession,
    @Param('organizationId', UuidPipe) organizationId: string,
    @ZodBody(listingLimitSchema) body: ListingLimitInput,
  ) {
    await this.organizations.setListingLimit(userId, organizationId, body);
  }

  /** POST porque cada consulta deja auditoría con su motivo. */
  @Post(':organizationId/legal-info')
  @HttpCode(200)
  @Authenticated('platform')
  @ApiResult(200, legalInfoSchema, 400, 401, 403, 404)
  readLegalInfo(
    @CurrentSession() { userId }: AuthSession,
    @Param('organizationId', UuidPipe) organizationId: string,
    @ZodBody(accessReasonSchema) { reason }: z.infer<typeof accessReasonSchema>,
  ) {
    return this.organizations.readLegalInfo(userId, organizationId, reason);
  }
}
