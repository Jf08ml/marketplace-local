import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/index.js';
import { BusinessesModule } from '../businesses/index.js';
import { CatalogModule } from '../catalog/index.js';
import { AdminReportsController } from './admin-reports.controller.js';
import { ModerationController } from './moderation.controller.js';
import { ModerationRepository } from './moderation.repository.js';
import { ModerationService } from './moderation.service.js';
import { ReportsController } from './reports.controller.js';
import { ReportsRepository } from './reports.repository.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [AuthModule, BusinessesModule, CatalogModule],
  controllers: [ModerationController, ReportsController, AdminReportsController],
  providers: [ModerationService, ModerationRepository, ReportsService, ReportsRepository],
})
export class ModerationModule {}
