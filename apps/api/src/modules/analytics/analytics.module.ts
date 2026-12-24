import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/index.js';
import { AnalyticsCleanupModule } from './analytics-cleanup.module.js';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';
import { SearchTermsController } from './search-terms.controller.js';
import { SearchTermsService } from './search-terms.service.js';

@Module({
  imports: [AuthModule, AnalyticsCleanupModule],
  controllers: [EventsController, SearchTermsController],
  providers: [EventsService, SearchTermsService],
})
export class AnalyticsModule {}
