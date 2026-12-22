import {
  applyDecorators,
  createParamDecorator,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  UseGuards,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { ENV, type Env } from '../../config/env.js';
import { AuthService, type AuthSession } from './auth.service.js';

declare module 'express' {
  interface Request {
    auth?: AuthSession;
  }
}

/** En producción `__Host-` obliga a Secure, Path=/ y sin Domain. */
export const sessionCookieName = (env: Env) =>
  env.NODE_ENV === 'production' ? '__Host-session' : 'session';

export function readCookie(request: Request, name: string): string | undefined {
  for (const part of request.headers.cookie?.split(';') ?? []) {
    const index = part.indexOf('=');
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return undefined;
}

export function setSessionCookie(response: Response, env: Env, token: string, expires: Date) {
  response.cookie(sessionCookieName(env), token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires,
  });
}

export function clearSessionCookie(response: Response, env: Env) {
  response.clearCookie(sessionCookieName(env), {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
}

type Level = 'account' | 'platform';
const LEVEL = 'auth:level';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    // Ningún intermediario debe guardar respuestas privadas.
    http.getResponse<Response>().setHeader('Cache-Control', 'no-store');
    const token = readCookie(request, sessionCookieName(this.env));
    const session = token ? await this.auth.resolveSession(token) : null;
    if (!session) throw new UnauthorizedException('Inicia sesión para continuar.');
    request.auth = session;
    const level = this.reflector.get<Level>(LEVEL, context.getHandler()) ?? 'account';
    // /admin exige administrador vigente y segundo factor comprobado en esta sesión.
    if (level === 'platform' && !(session.platformAdmin && session.twoFactorVerified)) {
      throw new ForbiddenException('Se requiere el segundo factor.');
    }
    return true;
  }
}

/** Exige sesión. Con 'platform', además administrador con segundo factor. */
export const Authenticated = (level: Level = 'account') =>
  applyDecorators(SetMetadata(LEVEL, level), UseGuards(SessionGuard));

export const CurrentSession = createParamDecorator(
  (_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<Request>().auth!,
);
