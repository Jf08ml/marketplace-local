import { Inject, Injectable } from '@nestjs/common';
import type { PublicEvent } from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import { ENV, type Env } from '../../config/env.js';
import { DatabaseService } from '../../database/database.service.js';
import { AuthService, RateLimiter } from '../auth/index.js';
import { isRobot, visitorHash, visitorKey } from './visitor.js';

const HOUR = 60 * 60 * 1000;

export interface Visitor {
  ip: string;
  userAgent: string;
  sessionToken: string | undefined;
}

@Injectable()
export class EventsService {
  private readonly key: Buffer;

  constructor(
    private readonly db: DatabaseService,
    private readonly auth: AuthService,
    private readonly limiter: RateLimiter,
    @Inject(ENV) env: Env,
  ) {
    this.key = visitorKey(env.AUTH_ENCRYPTION_KEY);
  }

  /** No dice si guardó algo: lo que no existe o no es público se ignora. */
  async record(event: PublicEvent, { ip, userAgent, sessionToken }: Visitor): Promise<void> {
    if (isRobot(userAgent)) return;
    const visitor = visitorHash(this.key, ip, userAgent);
    // El límite por conexión es amplio: muchos celulares comparten la misma IP del operador.
    this.limiter.consume([
      { key: `event:visitor:${visitor}`, limit: 60, windowMs: HOUR },
      { key: `event:ip:${ip}`, limit: 600, windowMs: HOUR },
    ]);
    // Solo para no contar a los miembros del negocio. No se guarda.
    const session = sessionToken ? await this.auth.resolveSession(sessionToken) : null;
    await this.db.asPublic((tx) =>
      tx.execute(sql`select pub.record_contact(${event.business}, ${event.listing ?? null},
        ${event.branch ?? null}, ${event.channel}, ${visitor}, ${session?.userId ?? null}::uuid)`),
    );
  }
}
