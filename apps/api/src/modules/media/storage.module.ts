import { Module } from '@nestjs/common';
import { MediaProcessor } from './media-processor.js';
import { Storage } from './storage.js';

/** Lo que necesita el worker aparte: ni sesiones ni rutas. */
@Module({ providers: [Storage, MediaProcessor], exports: [Storage] })
export class StorageModule {}
