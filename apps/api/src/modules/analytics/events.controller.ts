import { Controller, Header, HttpCode, Inject, Post, Req } from '@nestjs/common';
import { publicEventSchema, type PublicEvent } from '@marketplace/contracts';
import type { Request } from 'express';
import { clientIp } from '../../common/client-ip.js';
import { ApiResult, ZodBody } from '../../common/openapi.js';
import { ENV, type Env } from '../../config/env.js';
import { readCookie, sessionCookieName } from '../auth/index.js';
import { EventsService } from './events.service.js';

/** La web lo llama en segundo plano: si falla, el contacto se abre igual (CA-02). */
@Controller('v1/public/events')
export class EventsController {
  constructor(
    private readonly events: EventsService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Post()
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  @ApiResult(204, null, 400, 429)
  async record(@ZodBody(publicEventSchema) event: PublicEvent, @Req() request: Request) {
    await this.events.record(event, {
      ip: clientIp(request, this.env.PROXY_SHARED_SECRET),
      userAgent: request.get('user-agent') ?? '',
      sessionToken: readCookie(request, sessionCookieName(this.env)),
    });
  }
}
