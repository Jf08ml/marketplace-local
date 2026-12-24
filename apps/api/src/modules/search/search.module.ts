import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/index.js';
import { CatalogModule } from '../catalog/index.js';
import { SearchIndexModule } from './search-index.module.js';
import { SearchController } from './search.controller.js';
import { SearchService } from './search.service.js';
import { SynonymsController } from './synonyms.controller.js';
import { SynonymsService } from './synonyms.service.js';

@Module({
  imports: [AuthModule, CatalogModule, SearchIndexModule],
  controllers: [SearchController, SynonymsController],
  providers: [SearchService, SynonymsService],
})
export class SearchModule {}
