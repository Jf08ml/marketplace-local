import { Controller, Get, HttpCode, Inject, Param, Post, Req } from '@nestjs/common';
import {
  acceptedInvitationSchema,
  createInvitationSchema,
  invitationListSchema,
  invitationPreviewSchema,
  receivedInvitationListSchema,
  tokenSchema,
  type CreateInvitationInput,
  type Organization,
} from '@marketplace/contracts';
import type { Request } from 'express';
import type { z } from 'zod';
import { clientIp } from '../../common/client-ip.js';
import { ApiResult, ZodBody } from '../../common/openapi.js';
import { UuidPipe } from '../../common/uuid.pipe.js';
import { ENV, type Env } from '../../config/env.js';
import { Authenticated, CurrentSession, type AuthSession } from '../auth/index.js';
import { InvitationsService } from './invitations.service.js';
import { CurrentOrganization, OrganizationAccess } from './organization.guard.js';

/** Lado de la organización que invita. */
@Controller('v1/orgs/:orgId/invitations')
export class OrganizationInvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Get()
  @OrganizationAccess('members.manage')
  @ApiResult(200, invitationListSchema, 401, 403, 404)
  list(@CurrentSession() session: AuthSession, @CurrentOrganization() organization: Organization) {
    return this.invitations.listPending(session.userId, organization.id);
  }

  @Post()
  @HttpCode(204)
  @OrganizationAccess('members.manage')
  @ApiResult(204, null, 400, 401, 403, 404, 409, 429, 503)
  async create(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() organization: Organization,
    @ZodBody(createInvitationSchema) body: CreateInvitationInput,
  ) {
    await this.invitations.create(session.userId, organization, body);
  }

  @Post(':invitationId/revoke')
  @HttpCode(204)
  @OrganizationAccess('members.manage')
  @ApiResult(204, null, 401, 403, 404)
  async revoke(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() organization: Organization,
    @Param('invitationId', UuidPipe) invitationId: string,
  ) {
    await this.invitations.revoke(session.userId, organization.id, invitationId);
  }
}

/** Lado de la persona invitada. */
@Controller('v1/invitations')
export class InvitationsController {
  constructor(
    private readonly invitations: InvitationsService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get()
  @Authenticated()
  @ApiResult(200, receivedInvitationListSchema, 401)
  list(@CurrentSession() session: AuthSession) {
    return this.invitations.listReceived(session.userId);
  }

  /** POST para que el token no quede en direcciones ni registros. No cambia nada. */
  @Post('preview')
  @HttpCode(200)
  @ApiResult(200, invitationPreviewSchema, 400, 404, 429)
  preview(@ZodBody(tokenSchema) { token }: z.infer<typeof tokenSchema>, @Req() request: Request) {
    return this.invitations.preview(token, clientIp(request, this.env.PROXY_SHARED_SECRET));
  }

  @Post(':invitationId/accept')
  @HttpCode(200)
  @Authenticated()
  @ApiResult(200, acceptedInvitationSchema, 401, 404)
  accept(
    @CurrentSession() session: AuthSession,
    @Param('invitationId', UuidPipe) invitationId: string,
  ) {
    return this.invitations.accept(session.userId, invitationId);
  }
}
