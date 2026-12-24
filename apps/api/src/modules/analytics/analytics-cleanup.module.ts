import { Injectable, Module, type OnModuleInit } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service.js';
import { JobRegistry } from '../jobs/index.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Parte del worker: borra el detalle con más de 90 días. La base decide qué está vencido. */
@Injectable()
export class AnalyticsCleanup implements OnModuleInit {
  constructor(
    private readonly db: DatabaseService,
    private readonly registry: JobRegistry,
  ) {}

  onModuleInit(): void {
    this.registry.registerPeriodic(DAY_MS, () => this.run());
  }

  async run(): Promise<void> {
    await this.db.asQueue((tx) => tx.execute(sql`select app.purge_analytics()`));
  }
}

@Module({ providers: [AnalyticsCleanup] })
export class AnalyticsCleanupModule {}
