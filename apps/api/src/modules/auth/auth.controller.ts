import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import {
  emailSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  tokenSchema,
  twoFactorCodeSchema,
  twoFactorVerifySchema,
} from '@marketplace/contracts';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { clientIp } from '../../common/client-ip.js';
import { ZodPipe } from '../../common/zod.pipe.js';
import { ENV, type Env } from '../../config/env.js';
import { DatabaseService } from '../../database/database.service.js';
import { AuthService, type AuthSession, type RequestMeta } from './auth.service.js';
import {
  Authenticated,
  clearSessionCookie,
  CurrentSession,
  setSessionCookie,
} from './session.guard.js';

const ACCEPTED = { message: 'Si los datos son correctos, recibirás un correo en unos minutos.' };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: DatabaseService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  private meta(request: Request): RequestMeta {
    return {
      ip: clientIp(request, this.env.PROXY_SHARED_SECRET),
      userAgent: request.get('user-agent'),
    };
  }

  @Post('register')
  @HttpCode(202)
  async register(
    @Body(new ZodPipe(registerSchema)) body: z.infer<typeof registerSchema>,
    @Req() request: Request,
  ) {
    await this.auth.register(body, this.meta(request));
    return ACCEPTED;
  }

  @Post('verify-email')
  @HttpCode(204)
  async verifyEmail(@Body(new ZodPipe(tokenSchema)) body: z.infer<typeof tokenSchema>) {
    await this.auth.verifyEmail(body.token);
  }

  @Post('resend-verification')
  @HttpCode(202)
  async resend(
    @Body(new ZodPipe(emailSchema)) body: z.infer<typeof emailSchema>,
    @Req() request: Request,
  ) {
    await this.auth.resendVerification(body.email, this.meta(request));
    return ACCEPTED;
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body(new ZodPipe(loginSchema)) body: z.infer<typeof loginSchema>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const session = await this.auth.login(body.email, body.password, this.meta(request));
    setSessionCookie(response, this.env, session.token, session.expiresAt);
    return { twoFactor: session.twoFactor };
  }

  @Post('logout')
  @HttpCode(204)
  @Authenticated()
  async logout(
    @CurrentSession() session: AuthSession,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.logout(session);
    clearSessionCookie(response, this.env);
  }

  @Post('logout-others')
  @HttpCode(200)
  @Authenticated()
  async logoutOthers(@CurrentSession() session: AuthSession) {
    return { closed: await this.auth.logoutOthers(session) };
  }

  @Get('me')
  @Authenticated()
  async me(@CurrentSession() session: AuthSession) {
    const [profile] = await this.db.asAccount(session.userId, (tx) =>
      tx.query.userProfiles.findMany({ columns: { fullName: true } }),
    );
    return {
      id: session.userId,
      email: session.email,
      fullName: profile?.fullName ?? null,
      platformAdmin: session.platformAdmin,
      twoFactor: { enabled: session.twoFactorEnabled, verified: session.twoFactorVerified },
    };
  }

  @Post('password/forgot')
  @HttpCode(202)
  async forgot(
    @Body(new ZodPipe(emailSchema)) body: z.infer<typeof emailSchema>,
    @Req() request: Request,
  ) {
    await this.auth.forgotPassword(body.email, this.meta(request));
    return ACCEPTED;
  }

  @Post('password/reset')
  @HttpCode(204)
  async reset(
    @Body(new ZodPipe(resetPasswordSchema)) body: z.infer<typeof resetPasswordSchema>,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.resetPassword(body.token, body.password);
    clearSessionCookie(response, this.env);
  }

  @Post('two-factor/setup')
  @Authenticated()
  setupTwoFactor(@CurrentSession() session: AuthSession) {
    return this.auth.setupTwoFactor(session);
  }

  @Post('two-factor/enable')
  @HttpCode(200)
  @Authenticated()
  enableTwoFactor(
    @CurrentSession() session: AuthSession,
    @Body(new ZodPipe(twoFactorCodeSchema)) body: z.infer<typeof twoFactorCodeSchema>,
  ) {
    return this.auth.enableTwoFactor(session, body.code);
  }

  @Post('two-factor/verify')
  @HttpCode(204)
  @Authenticated()
  async verifyTwoFactor(
    @CurrentSession() session: AuthSession,
    @Body(new ZodPipe(twoFactorVerifySchema)) body: z.infer<typeof twoFactorVerifySchema>,
  ) {
    await this.auth.verifyTwoFactor(session, body);
  }
}
