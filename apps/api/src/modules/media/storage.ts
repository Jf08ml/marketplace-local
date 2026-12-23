import { Inject, Injectable } from '@nestjs/common';
import type { Image } from '@marketplace/contracts';
import { AwsClient, AwsV4Signer } from 'aws4fetch';
import { ENV, type Env, type WorkerEnv } from '../../config/env.js';

const UPLOAD_SECONDS = 300;
const TIMEOUT_MS = 60_000;

export class StorageError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** Archivos en un servicio compatible con S3: Cloudflare R2 en la nube, VersityGW en local. */
@Injectable()
export class Storage {
  private readonly env;
  private readonly client;

  constructor(@Inject(ENV) env: Env | WorkerEnv) {
    this.env = env.STORAGE;
    this.client = this.env && new AwsClient({ ...credentials(this.env), retries: 2 });
  }

  get configured(): boolean {
    return this.env !== null;
  }

  /**
   * URL para subir un solo archivo al espacio privado, sin pasar por la API. La firma incluye el
   * tipo y el tamaño; aun así el worker los comprueba, porque el contenido no es confiable.
   */
  async uploadUrl(key: string, contentType: string, sizeBytes: number): Promise<string> {
    const env = this.require();
    const url = new URL(this.url(env.S3_BUCKET_PRIVATE, key));
    url.searchParams.set('X-Amz-Expires', String(UPLOAD_SECONDS));
    const signed = await new AwsV4Signer({
      ...credentials(env),
      method: 'PUT',
      url: url.href,
      headers: { 'content-type': contentType, 'content-length': String(sizeBytes) },
      signQuery: true,
      allHeaders: true,
    }).sign();
    return signed.url.href;
  }

  /** Contenido de un archivo privado, `null` si no existe o `too-large` si supera el máximo. */
  async readPrivate(key: string, maxBytes: number): Promise<Buffer | 'too-large' | null> {
    const response = await this.send(this.require().S3_BUCKET_PRIVATE, key, { method: 'GET' }, 404);
    if (response.status === 404) return null;
    const chunks: Uint8Array[] = [];
    let size = 0;
    // Se cuenta lo recibido: no se confía en el tamaño declarado.
    for await (const chunk of response.body!) {
      size += chunk.length;
      if (size > maxBytes) return 'too-large';
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, size);
  }

  async writePublic(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.send(this.require().S3_BUCKET_PUBLIC, key, {
      method: 'PUT',
      body: new Uint8Array(body),
      headers: {
        'content-type': contentType,
        // Un día: una imagen retirada no debe quedar meses en cachés ajenas.
        'cache-control': 'public, max-age=86400',
      },
    });
  }

  /** Borrar un archivo que no existe no es un error. */
  async deletePrivate(key: string): Promise<void> {
    await this.delete(this.require().S3_BUCKET_PRIVATE, key);
  }

  async deletePublic(key: string): Promise<void> {
    await this.delete(this.require().S3_BUCKET_PUBLIC, key);
  }

  publicUrl(key: string): string {
    return `${this.require().S3_PUBLIC_URL}/${key}`;
  }

  /** Los tres tamaños de una imagen. `null` si no hay almacenamiento configurado. */
  publicUrls(keys: Image): Image | null {
    if (!this.configured) return null;
    return {
      small: this.publicUrl(keys.small),
      medium: this.publicUrl(keys.medium),
      large: this.publicUrl(keys.large),
    };
  }

  private async delete(bucket: string, key: string) {
    const response = await this.send(bucket, key, { method: 'DELETE' }, 404);
    await response.body?.cancel();
  }

  private async send(bucket: string, key: string, init: RequestInit, allowed?: number) {
    const response = await this.client!.fetch(this.url(bucket, key), {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok || response.status === allowed) return response;
    await response.body?.cancel();
    throw new StorageError(`STORAGE_${response.status}`);
  }

  private url(bucket: string, key: string) {
    return `${this.require().S3_ENDPOINT}/${bucket}/${key}`;
  }

  private require() {
    if (!this.env) throw new StorageError('STORAGE_NOT_CONFIGURED');
    return this.env;
  }
}

function credentials(env: NonNullable<Env['STORAGE']>) {
  return {
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    region: env.S3_REGION,
    service: 's3',
  };
}
