import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { ProblemFilter } from './common/problem.filter.js';
import { ConfigModule } from './config/config.module.js';
import { ENV, type Env } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { AnalyticsModule } from './modules/analytics/index.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BusinessesModule } from './modules/businesses/businesses.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { ImportsModule } from './modules/imports/index.js';
import { JobsModule } from './modules/jobs/index.js';
import { MailModule } from './modules/mail/mailer.js';
import { MediaModule } from './modules/media/index.js';
import { ModerationModule } from './modules/moderation/moderation.module.js';
import { OrganizationsModule } from './modules/organizations/organizations.module.js';
import { SearchModule } from './modules/search/index.js';
import { TerritoryModule } from './modules/territory/territory.module.js';

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        pinoHttp: {
          level: env.LOG_LEVEL,
          genReqId: (_request, response) => {
            const id = randomUUID();
            response.setHeader('X-Request-Id', id);
            return id;
          },
          // Sin cabeceras, cuerpo ni parámetros: pueden contener datos personales.
          serializers: {
            req: (request: { id: string; method: string; url: string }) => ({
              id: request.id,
              method: request.method,
              path: request.url.split('?')[0],
            }),
            res: (response: { statusCode: number }) => ({ statusCode: response.statusCode }),
          },
          autoLogging: { ignore: (request) => request.url?.startsWith('/api/health') ?? false },
        },
      }),
    }),
    DatabaseModule,
    MailModule,
    JobsModule,
    HealthModule,
    AuthModule,
    OrganizationsModule,
    TerritoryModule,
    CatalogModule,
    MediaModule,
    ImportsModule,
    BusinessesModule,
    ModerationModule,
    SearchModule,
    AnalyticsModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: ProblemFilter }],
})
export class AppModule {}
