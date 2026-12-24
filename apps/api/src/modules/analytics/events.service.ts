import { Inject, Injectable } from '@nestjs/common';
import type { PublicEvent } from '@marketplace/contracts';
import { sql, type SQL } from 'drizzle-orm';
import { ENV, type Env } from '../../config/env.js';
import { DatabaseService } from '../../database/database.service.js';
import { AuthService, RateLimiter } from '../auth/index.js';
import { redact } from './redact.js';
import { isRobot, visitorHash, visitorKey } from './visitor.js';

const HOUR = 60 * 60 * 1000;
/** Por visitante y hora. Cada tipo cuenta aparte: navegar mucho no impide registrar un contacto. */
const LIMITS: Record<PublicEvent['type'], number> = { CONTACT: 60, SEARCH: 120, VIEW: 240 };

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
      { key: `event:${event.type}:visitor:${visitor}`, limit: LIMITS[event.type], windowMs: HOUR },
      { key: `event:${event.type}:ip:${ip}`, limit: LIMITS[event.type] * 10, windowMs: HOUR },
    ]);
    // Solo para no contar a los miembros del negocio. No se guarda.
    const session =
      sessionToken && event.type !== 'SEARCH' ? await this.auth.resolveSession(sessionToken) : null;
    await this.db.asPublic((tx) => tx.execute(statement(event, visitor, session?.userId ?? null)));
  }
}

function statement(event: PublicEvent, visitor: string, userId: string | null): SQL {
  switch (event.type) {
    case 'CONTACT':
      return sql`select pub.record_contact(${event.business}, ${event.listing ?? null},
        ${event.branch ?? null}, ${event.channel}, ${visitor}, ${userId}::uuid)`;
    case 'VIEW':
      return sql`select pub.record_view(${event.business}, ${event.listing ?? null},
        ${event.source}, ${visitor}, ${userId}::uuid)`;
    case 'SEARCH': {
      const { q, city, neighborhood, ...filters } = event.search;
      const { text, removed } = redact(q);
      return sql`select pub.record_search(${text}, ${removed}, ${JSON.stringify(filters)}::jsonb,
        ${city}, ${neighborhood ?? null}, ${event.results}::smallint, ${visitor})`;
    }
  }
}
