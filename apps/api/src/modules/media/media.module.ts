import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/index.js';
import { MediaController } from './media.controller.js';
import { MediaService } from './media.service.js';
import { StorageModule } from './storage.module.js';

@Module({
  imports: [OrganizationsModule, StorageModule],
  controllers: [MediaController],
  providers: [MediaService],
})
export class MediaModule {}
