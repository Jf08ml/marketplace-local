import { Injectable, type OnModuleInit } from '@nestjs/common';
import {
  IMAGE_SIZES,
  MAX_IMAGE_BYTES,
  type ImageSize,
  type MediaPurpose,
} from '@marketplace/contracts';
import { eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service.js';
import { mediaAssets } from '../../database/schema/index.js';
import { JobRegistry, type Job } from '../jobs/index.js';
import { processImage } from './image.js';
import { Storage } from './storage.js';

const HOUR_MS = 3_600_000;

/** Se calculan con el identificador: así también se borran si el proceso murió a la mitad. */
const variantKeys = (id: string) =>
  Object.fromEntries(IMAGE_SIZES.map((size) => [size, `images/${id}/${size}.webp`])) as Record<
    ImageSize,
    string
  >;

/** Parte del worker: procesa lo subido y borra lo que nadie usa. */
@Injectable()
export class MediaProcessor implements OnModuleInit {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: Storage,
    private readonly registry: JobRegistry,
  ) {}

  onModuleInit(): void {
    // Sin almacenamiento, las tareas esperan en la cola.
    if (!this.storage.configured) return;
    this.registry.register('media.process', (job, signal) => this.process(job, signal));
    this.registry.registerPeriodic(HOUR_MS, () => this.removeExpired());
  }

  async process(job: Job, signal: AbortSignal): Promise<void> {
    const [media] = await this.db.asJob(job.id, (tx) =>
      tx
        .select({
          id: mediaAssets.id,
          purpose: mediaAssets.purpose,
          status: mediaAssets.status,
          storageKey: mediaAssets.storageKey,
        })
        .from(mediaAssets),
    );
    if (!media) return;
    if (media.status === 'PROCESSING') {
      const input = await this.storage.readPrivate(media.storageKey, MAX_IMAGE_BYTES);
      const image =
        input instanceof Buffer ? await processImage(input, media.purpose as MediaPurpose) : null;
      const variants = variantKeys(media.id);
      if (image) {
        for (const size of IMAGE_SIZES) {
          signal.throwIfAborted();
          await this.storage.writePublic(variants[size], image.variants[size], 'image/webp');
        }
      }
      signal.throwIfAborted();
      await this.db.asJob(job.id, (tx) =>
        tx
          .update(mediaAssets)
          .set(
            image
              ? {
                  status: 'READY',
                  mimeType: image.mimeType,
                  sizeBytes: (input as Buffer).length,
                  width: image.width,
                  height: image.height,
                  variants,
                }
              : { status: 'REJECTED' },
          )
          .where(eq(mediaAssets.id, media.id)),
      );
    }
    // El original conserva los metadatos, quizá la ubicación: no se guarda. Va al final y también
    // en un reintento, por si el proceso murió después de guardar el resultado.
    await this.storage.deletePrivate(media.storageKey);
  }

  /** Borra del almacenamiento y después el registro, para no dejar archivos sin dueño. */
  async removeExpired(): Promise<void> {
    const expired = await this.db.asQueue(
      async (tx) =>
        (
          await tx.execute<{ id: string; storage_key: string }>(
            sql`select * from app.take_expired_media()`,
          )
        ).rows,
    );
    for (const { id, storage_key: storageKey } of expired) {
      await this.storage.deletePrivate(storageKey);
      for (const key of Object.values(variantKeys(id))) await this.storage.deletePublic(key);
      await this.db.asQueue((tx) => tx.execute(sql`select app.forget_media(${id})`));
    }
  }
}
