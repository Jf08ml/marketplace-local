import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { CreateUploadInput, Media, Upload } from '@marketplace/contracts';
import { eq, sql } from 'drizzle-orm';
import { translateDatabaseError } from '../../common/database-error.js';
import { DatabaseService, type Transaction } from '../../database/database.service.js';
import { mediaAssets } from '../../database/schema/index.js';
import { RateLimiter } from '../auth/index.js';
import { Storage } from './storage.js';

const HOUR = 3_600_000;
const ERRORS = {
  MEDIA_FORBIDDEN: 'No tienes permiso para subir este archivo.',
  MEDIA_NOT_FOUND: 'No encontramos el archivo.',
};

interface Actor {
  userId: string;
  orgId: string;
}

@Injectable()
export class MediaService {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: Storage,
    private readonly limiter: RateLimiter,
  ) {}

  async createUpload(actor: Actor, input: CreateUploadInput): Promise<Upload> {
    if (!this.storage.configured) {
      throw new ServiceUnavailableException('Subir archivos todavía no está disponible.');
    }
    this.limiter.consume([{ key: `media:create:${actor.userId}`, limit: 200, windowMs: HOUR }]);
    const media = await this.run(actor, async (tx) => {
      const { rows } = await tx.execute<{ id: string; storage_key: string }>(
        sql`select * from app.create_media(${input.purpose}, ${input.filename})`,
      );
      return rows[0]!;
    });
    return {
      id: media.id,
      url: await this.storage.uploadUrl(media.storage_key, input.contentType, input.sizeBytes),
    };
  }

  completeUpload(actor: Actor, mediaId: string): Promise<Media> {
    return this.run(actor, async (tx) => {
      await tx.execute(sql`select app.enqueue_media(${mediaId})`);
      return this.find(tx, mediaId);
    });
  }

  get(actor: Actor, mediaId: string): Promise<Media> {
    return this.run(actor, (tx) => this.find(tx, mediaId));
  }

  private async find(tx: Transaction, mediaId: string): Promise<Media> {
    const [media] = await tx
      .select({ id: mediaAssets.id, status: mediaAssets.status })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, mediaId));
    if (!media) throw new NotFoundException(ERRORS.MEDIA_NOT_FOUND);
    return media;
  }

  private run<T>({ userId, orgId }: Actor, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.db.asOrganization(userId, orgId, work).catch((error: unknown) => {
      throw translateDatabaseError(error, ERRORS);
    });
  }
}
