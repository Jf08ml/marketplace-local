import { Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import {
  createListingSchema,
  listingListSchema,
  listingSchema,
  listListingsSchema,
  matchPhotosSchema,
  photoMatchesSchema,
  setListingImagesSchema,
  updateListingSchema,
  type CreateListingInput,
  type ListListingsInput,
  type MatchPhotosInput,
  type Organization,
  type SetListingImagesInput,
  type UpdateListingInput,
} from '@marketplace/contracts';
import { ApiResult, ZodBody, ZodQuery } from '../../common/openapi.js';
import { UuidPipe } from '../../common/uuid.pipe.js';
import { CurrentSession, type AuthSession } from '../auth/index.js';
import { CurrentOrganization, OrganizationAccess } from '../organizations/index.js';
import { ListingsService } from './listings.service.js';

const actor = (session: AuthSession, organization: Organization) => ({
  userId: session.userId,
  orgId: organization.id,
});

/** Las escrituras devuelven la publicación completa, para que la pantalla no la vuelva a pedir. */
@Controller('v1/orgs/:orgId/listings')
export class ListingsController {
  constructor(private readonly listings: ListingsService) {}

  @Get()
  @OrganizationAccess()
  @ApiResult(200, listingListSchema, 400, 401, 404)
  list(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @ZodQuery(listListingsSchema) query: ListListingsInput,
  ) {
    return this.listings.list(actor(session, org), query);
  }

  @Post()
  @OrganizationAccess('listings.edit')
  @ApiResult(201, listingSchema, 400, 401, 403, 404, 409, 429)
  create(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @ZodBody(createListingSchema) body: CreateListingInput,
  ) {
    return this.listings.create(actor(session, org), body);
  }

  /** Fotos en lote: a qué publicación corresponde cada archivo. No guarda nada. */
  @Post('match-photos')
  @HttpCode(200)
  @OrganizationAccess('listings.edit')
  @ApiResult(200, photoMatchesSchema, 400, 401, 403, 404)
  matchPhotos(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @ZodBody(matchPhotosSchema) body: MatchPhotosInput,
  ) {
    return this.listings.matchPhotos(actor(session, org), body);
  }

  @Get(':listingId')
  @OrganizationAccess()
  @ApiResult(200, listingSchema, 401, 404)
  get(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('listingId', UuidPipe) listingId: string,
  ) {
    return this.listings.get(actor(session, org), listingId);
  }

  @Put(':listingId')
  @OrganizationAccess('listings.edit')
  @ApiResult(200, listingSchema, 400, 401, 403, 404, 409)
  update(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('listingId', UuidPipe) listingId: string,
    @ZodBody(updateListingSchema) body: UpdateListingInput,
  ) {
    return this.listings.update(actor(session, org), listingId, body);
  }

  @Put(':listingId/images')
  @OrganizationAccess('listings.edit')
  @ApiResult(200, listingSchema, 400, 401, 403, 404, 409)
  setImages(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('listingId', UuidPipe) listingId: string,
    @ZodBody(setListingImagesSchema) { mediaIds }: SetListingImagesInput,
  ) {
    return this.listings.setImages(actor(session, org), listingId, mediaIds);
  }

  /** El precio y la disponibilidad siguen vigentes. */
  @Post(':listingId/confirm')
  @HttpCode(200)
  @OrganizationAccess('listings.edit')
  @ApiResult(200, listingSchema, 401, 403, 404, 409)
  confirm(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('listingId', UuidPipe) listingId: string,
  ) {
    return this.listings.confirm(actor(session, org), listingId);
  }

  /** Queda publicada, o en revisión si el negocio no está activo o el texto tiene una alerta. */
  @Post(':listingId/publish')
  @HttpCode(200)
  @OrganizationAccess('listings.publish')
  @ApiResult(200, listingSchema, 401, 403, 404, 409)
  publish(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('listingId', UuidPipe) listingId: string,
  ) {
    return this.listings.transition(actor(session, org), listingId, 'PUBLISH');
  }

  @Post(':listingId/pause')
  @HttpCode(200)
  @OrganizationAccess('listings.publish')
  @ApiResult(200, listingSchema, 401, 403, 404, 409)
  pause(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('listingId', UuidPipe) listingId: string,
  ) {
    return this.listings.transition(actor(session, org), listingId, 'PAUSE');
  }

  @Post(':listingId/archive')
  @HttpCode(200)
  @OrganizationAccess('listings.publish')
  @ApiResult(200, listingSchema, 401, 403, 404, 409)
  archive(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('listingId', UuidPipe) listingId: string,
  ) {
    return this.listings.transition(actor(session, org), listingId, 'ARCHIVE');
  }
}
