import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/index.js';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';

@Module({
  imports: [AuthModule],
  controllers: [EventsController],
  providers: [EventsService],
})
export class AnalyticsModule {}
