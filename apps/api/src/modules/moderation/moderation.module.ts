import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/index.js';
import { BusinessesModule } from '../businesses/index.js';
import { CatalogModule } from '../catalog/index.js';
import { ModerationController } from './moderation.controller.js';
import { ModerationRepository } from './moderation.repository.js';
import { ModerationService } from './moderation.service.js';

@Module({
  imports: [AuthModule, BusinessesModule, CatalogModule],
  controllers: [ModerationController],
  providers: [ModerationService, ModerationRepository],
})
export class ModerationModule {}
