import { Injectable, Module, type OnModuleInit } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service.js';
import { JobRegistry } from '../jobs/index.js';

/** Parte del worker: prepara el texto de la publicación de su tarea. Todo ocurre en la base. */
@Injectable()
class SearchIndexer implements OnModuleInit {
  constructor(
    private readonly db: DatabaseService,
    private readonly registry: JobRegistry,
  ) {}

  onModuleInit(): void {
    this.registry.register('search.reindex-listing', async (job) => {
      await this.db.asJob(job.id, (tx) => tx.execute(sql`select app.index_listing()`));
    });
  }
}

@Module({ providers: [SearchIndexer] })
export class SearchIndexModule {}
