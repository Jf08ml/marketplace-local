import { Controller, Get, HttpCode, Param, Post, StreamableFile } from '@nestjs/common';
import { ApiProduces } from '@nestjs/swagger';
import {
  confirmImportSchema,
  createImportSchema,
  importListSchema,
  importRowListSchema,
  importSchema,
  IMPORT_TYPES,
  listImportRowsSchema,
  type ConfirmImportInput,
  type CreateImportInput,
  type ListImportRowsInput,
  type Organization,
} from '@marketplace/contracts';
import { ApiResult, ZodBody, ZodQuery } from '../../common/openapi.js';
import { UuidPipe } from '../../common/uuid.pipe.js';
import { CurrentSession, type AuthSession } from '../auth/index.js';
import { CurrentOrganization, OrganizationAccess } from '../organizations/index.js';
import { ImportsService } from './imports.service.js';
import { csvTemplate } from './template.js';

const [CSV, XLSX] = IMPORT_TYPES;
const FILE_NAME = 'plantilla-productos';

const actor = (session: AuthSession, organization: Organization) => ({
  userId: session.userId,
  orgId: organization.id,
});
const download = (content: Buffer, type: string, name: string) =>
  new StreamableFile(content, { type, disposition: `attachment; filename="${name}"` });

/** Subir el archivo (`media/uploads`), crear la importación, esperar `READY` y ver las filas. */
@Controller('v1/orgs/:orgId/imports')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Get()
  @OrganizationAccess('imports.run')
  @ApiResult(200, importListSchema, 401, 403, 404)
  list(@CurrentSession() session: AuthSession, @CurrentOrganization() org: Organization) {
    return this.imports.list(actor(session, org));
  }

  @Post()
  @OrganizationAccess('imports.run')
  @ApiResult(201, importSchema, 400, 401, 403, 404, 429)
  create(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @ZodBody(createImportSchema) body: CreateImportInput,
  ) {
    return this.imports.create(actor(session, org), body);
  }

  @Get('template.csv')
  @OrganizationAccess('imports.run')
  @ApiProduces(CSV)
  @ApiResult(200, null, 401, 403, 404)
  csv() {
    return download(csvTemplate(), CSV, `${FILE_NAME}.csv`);
  }

  @Get('template.xlsx')
  @OrganizationAccess('imports.run')
  @ApiProduces(XLSX)
  @ApiResult(200, null, 401, 403, 404)
  async xlsx() {
    return download(await this.imports.template(), XLSX, `${FILE_NAME}.xlsx`);
  }

  @Get(':importId')
  @OrganizationAccess('imports.run')
  @ApiResult(200, importSchema, 401, 403, 404)
  get(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('importId', UuidPipe) importId: string,
  ) {
    return this.imports.get(actor(session, org), importId);
  }

  @Get(':importId/rows')
  @OrganizationAccess('imports.run')
  @ApiResult(200, importRowListSchema, 400, 401, 403, 404)
  rows(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('importId', UuidPipe) importId: string,
    @ZodQuery(listImportRowsSchema) query: ListImportRowsInput,
  ) {
    return this.imports.rows(actor(session, org), importId, query);
  }

  /** Errores por fila, para corregir el archivo y volver a subirlo. */
  @Get(':importId/errors.csv')
  @OrganizationAccess('imports.run')
  @ApiProduces(CSV)
  @ApiResult(200, null, 401, 403, 404)
  async errors(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('importId', UuidPipe) importId: string,
  ) {
    const report = await this.imports.errors(actor(session, org), importId);
    return download(report, CSV, 'errores-de-importacion.csv');
  }

  /** Importa en segundo plano las filas válidas. Los avances se ven en la misma importación. */
  @Post(':importId/confirm')
  @HttpCode(200)
  @OrganizationAccess('imports.run')
  @ApiResult(200, importSchema, 400, 401, 403, 404, 409)
  confirm(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('importId', UuidPipe) importId: string,
    @ZodBody(confirmImportSchema) body: ConfirmImportInput,
  ) {
    return this.imports.confirm(actor(session, org), importId, body);
  }

  /** Descarta la vista previa. No hay nada que deshacer. */
  @Post(':importId/cancel')
  @HttpCode(200)
  @OrganizationAccess('imports.run')
  @ApiResult(200, importSchema, 401, 403, 404, 409)
  cancel(
    @CurrentSession() session: AuthSession,
    @CurrentOrganization() org: Organization,
    @Param('importId', UuidPipe) importId: string,
  ) {
    return this.imports.cancel(actor(session, org), importId);
  }
}
