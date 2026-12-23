import {
  applyDecorators,
  createParamDecorator,
  ForbiddenException,
  Injectable,
  NotFoundException,
  SetMetadata,
  UseGuards,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiParam } from '@nestjs/swagger';
import type { Organization, Permission } from '@marketplace/contracts';
import type { Request } from 'express';
import { isUuid } from '../../common/uuid.pipe.js';
import { SessionGuard } from '../auth/index.js';
import { ORGANIZATION_ERRORS } from './organization-errors.js';
import { OrganizationsService } from './organizations.service.js';

declare module 'express' {
  interface Request {
    organization?: Organization;
  }
}

const PERMISSION = 'organization:permission';

@Injectable()
export class OrganizationGuard implements CanActivate {
  constructor(
    private readonly organizations: OrganizationsService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const orgId = request.params.orgId;
    const organization = isUuid(orgId)
      ? await this.organizations.findCurrent(request.auth!.userId, orgId)
      : undefined;
    // Sin rol es la plataforma en una carga asistida: exige el segundo factor, como /admin.
    const allowed = organization && (organization.role || request.auth!.twoFactorVerified);
    // Ajena, suspendida o inexistente: misma respuesta, para no confirmar que existe (CA-05).
    if (!allowed) throw new NotFoundException(ORGANIZATION_ERRORS.ORGANIZATION_NOT_FOUND);
    const permission = this.reflector.get<Permission | undefined>(PERMISSION, context.getHandler());
    if (permission && !organization.permissions.includes(permission)) {
      throw new ForbiddenException(ORGANIZATION_ERRORS.PERMISSION_REQUIRED);
    }
    request.organization = organization;
    return true;
  }
}

/**
 * Obligatorio en toda ruta con `:orgId`: exige sesión, membresía activa (o carga asistida) y, si se
 * indica, un permiso.
 * La base vuelve a comprobarlo con RLS y en cada función.
 */
export const OrganizationAccess = (permission?: Permission) =>
  applyDecorators(
    SetMetadata(PERMISSION, permission),
    UseGuards(SessionGuard, OrganizationGuard),
    ApiParam({ name: 'orgId', schema: { type: 'string', format: 'uuid' } }),
  );

export const CurrentOrganization = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<Request>().organization!,
);
