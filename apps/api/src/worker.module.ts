import { Global, Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { ENV, loadWorkerEnv, type WorkerEnv } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { AnalyticsCleanupModule } from './modules/analytics/analytics-cleanup.module.js';
import { ImportWorkerModule } from './modules/imports/import-validator.js';
import { JobsModule } from './modules/jobs/index.js';
import { StorageModule } from './modules/media/index.js';
import { SearchIndexModule } from './modules/search/search-index.module.js';

@Global()
@Module({ providers: [{ provide: ENV, useFactory: () => loadWorkerEnv() }], exports: [ENV] })
class WorkerConfigModule {}

/** Worker como proceso aparte: solo recibe la credencial de `app_worker` (documento 03, §7.5). */
@Module({
  imports: [
    WorkerConfigModule,
    LoggerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: WorkerEnv) => ({ pinoHttp: { level: env.LOG_LEVEL } }),
    }),
    DatabaseModule,
    JobsModule,
    StorageModule,
    SearchIndexModule,
    AnalyticsCleanupModule,
    ImportWorkerModule,
  ],
})
export class WorkerModule {}
