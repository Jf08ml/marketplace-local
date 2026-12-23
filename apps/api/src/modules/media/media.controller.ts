import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  createUploadSchema,
  mediaSchema,
  uploadSchema,
  type CreateUploadInput,
  type Organization,
} from '@marketplace/contracts';
import { ApiResult, ZodBody } from '../../common/openapi.js';
import { UuidPipe } from '../../common/uuid.pipe.js';
import { CurrentSession, type AuthSession } from '../auth/index.js';
import { CurrentOrganization, OrganizationAccess } from '../organizations/index.js';
import { MediaService } from './media.service.js';

const actor = (session: AuthSession, organization: Organization) => ({
  userId: session.userId,
  orgId: organization.id,
});

/** Subir: pedir la URL, enviar el archivo a esa URL, avisar que terminó y esperar `READY`. */
@Controller('v1/orgs/:orgId/media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post('uploads')
  @OrganizationAccess()
  @ApiResult(201, uploadSchema, 400, 401, 403, 404, 429, 503)
  create(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @ZodBody(createUploadSchema) body: CreateUploadInput,
  ) {
    return this.media.createUpload(actor(session, org), body);
  }

  @Post(':mediaId/complete')
  @HttpCode(200)
  @OrganizationAccess()
  @ApiResult(200, mediaSchema, 401, 404)
  complete(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('mediaId', UuidPipe) mediaId: string,
  ) {
    return this.media.completeUpload(actor(session, org), mediaId);
  }

  @Get(':mediaId')
  @OrganizationAccess()
  @ApiResult(200, mediaSchema, 401, 404)
  get(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('mediaId', UuidPipe) mediaId: string,
  ) {
    return this.media.get(actor(session, org), mediaId);
  }
}
