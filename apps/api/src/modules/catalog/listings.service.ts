import { isDeepStrictEqual } from 'node:util';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateListingInput,
  Image,
  Listing,
  ListingList,
  ListListingsInput,
  MatchPhotosInput,
  PhotoMatches,
  UpdateListingInput,
} from '@marketplace/contracts';
import { translateDatabaseError, violatedConstraint } from '../../common/database-error.js';
import { randomSlug } from '../../common/slug.js';
import { DatabaseService, type Transaction } from '../../database/database.service.js';
import { RateLimiter } from '../auth/index.js';
import { Storage } from '../media/index.js';
import { LISTING_ERRORS } from './listing-errors.js';
import {
  ListingsRepository,
  PAGE_SIZE,
  type Actor,
  type ListingValues,
} from './listings.repository.js';

import { matchPhotos } from './match-photos.js';

const HOUR = 3_600_000;

@Injectable()
export class ListingsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repository: ListingsRepository,
    private readonly limiter: RateLimiter,
    private readonly storage: Storage,
  ) {}

  list(actor: Actor, input: ListListingsInput): Promise<ListingList> {
    return this.run(actor, async (tx) => {
      const rows = await this.repository.list(tx, input);
      const items = rows
        .slice(0, PAGE_SIZE)
        .map(({ coverKeys, ...item }) => ({ ...item, cover: this.imageUrls(coverKeys) }));
      return {
        items,
        nextCursor: rows.length > PAGE_SIZE ? items.at(-1)!.id : null,
        used: await this.repository.countUsed(tx),
      };
    });
  }

  get(actor: Actor, listingId: string) {
    return this.run(actor, (tx) => this.require(tx, listingId));
  }

  /** Lectura de la plataforma, de cualquier organización. */
  getForPlatform(tx: Transaction, listingId: string) {
    return this.require(tx, listingId);
  }

  create(actor: Actor, input: CreateListingInput): Promise<Listing> {
    this.limiter.consume([{ key: `listing:create:${actor.userId}`, limit: 200, windowMs: HOUR }]);
    return this.run(actor, async (tx) => {
      if (!(await this.repository.canAdd(tx, input.businessId))) {
        throw new BadRequestException(LISTING_ERRORS.BUSINESS_NOT_FOUND);
      }
      const id = await this.repository.insert(
        tx,
        actor,
        input.businessId,
        input.type,
        randomSlug(input.title, 'publicacion'),
        await this.values(tx, input),
      );
      await this.saveOffer(tx, actor, id, input);
      return this.require(tx, id);
    });
  }

  update(actor: Actor, listingId: string, input: UpdateListingInput) {
    return this.edit(actor, listingId, async (tx, current) => {
      if (current.type !== input.type) {
        throw new BadRequestException(LISTING_ERRORS.LISTING_TYPE_FIXED);
      }
      await this.repository.update(tx, actor, listingId, await this.values(tx, input));
      // Corregir el texto no confirma el precio ni la disponibilidad.
      if (!isDeepStrictEqual(current.offer, input.offer)) {
        await this.saveOffer(tx, actor, listingId, input);
      }
    });
  }

  /** «Siguen vigentes»: guarda la misma oferta con la fecha de hoy. */
  confirm(actor: Actor, listingId: string) {
    return this.edit(actor, listingId, (tx, current) =>
      this.saveOffer(tx, actor, listingId, current),
    );
  }

  matchPhotos(actor: Actor, { businessId, names }: MatchPhotosInput): Promise<PhotoMatches> {
    return this.run(actor, async (tx) => {
      if (!(await this.repository.canAdd(tx, businessId))) {
        throw new BadRequestException(LISTING_ERRORS.BUSINESS_NOT_FOUND);
      }
      const candidates = await this.repository.listForPhotos(tx, businessId);
      const files = matchPhotos(names, candidates);
      const used = new Set(files.map(({ listingId }) => listingId));
      return { files, listings: candidates.filter(({ id }) => used.has(id)) };
    });
  }

  setImages(actor: Actor, listingId: string, mediaIds: string[]) {
    return this.edit(actor, listingId, (tx) => this.repository.setImages(tx, listingId, mediaIds));
  }

  transition(actor: Actor, listingId: string, action: 'PUBLISH' | 'PAUSE' | 'ARCHIVE') {
    return this.run(actor, async (tx) => {
      await this.repository.transition(tx, listingId, action);
      return this.require(tx, listingId);
    });
  }

  /** Bloquea la publicación, aplica el cambio y devuelve cómo quedó. */
  private edit(
    actor: Actor,
    listingId: string,
    change: (tx: Transaction, current: Listing) => Promise<void>,
  ) {
    return this.run(actor, async (tx) => {
      const editable = await this.repository.lock(tx, listingId);
      const current = await this.require(tx, listingId);
      if (!editable) throw new ConflictException(LISTING_ERRORS.LISTING_ARCHIVED);
      await change(tx, current);
      return this.require(tx, listingId);
    });
  }

  private saveOffer(tx: Transaction, actor: Actor, id: string, input: UpdateListingInput) {
    return input.type === 'PRODUCT'
      ? this.repository.saveProductOffer(tx, actor, id, input.offer)
      : this.repository.saveServiceOffer(tx, actor, id, input.offer);
  }

  private async values(tx: Transaction, input: UpdateListingInput): Promise<ListingValues> {
    const { title, description, externalRef } = input;
    if (input.type === 'PRODUCT') {
      const { brand, modelReference, categoryId } = input;
      if (!(await this.repository.isProductCategory(tx, categoryId))) {
        throw new BadRequestException(LISTING_ERRORS.CATEGORY_NOT_ALLOWED);
      }
      return { title, description, externalRef, brand, modelReference, categoryId };
    }
    const categoryId = await this.repository.categoryOfService(tx, input.offer.serviceTypeId);
    if (!categoryId) throw new BadRequestException(LISTING_ERRORS.SERVICE_TYPE_NOT_FOUND);
    return { title, description, externalRef, brand: null, modelReference: null, categoryId };
  }

  private async require(tx: Transaction, listingId: string): Promise<Listing> {
    const row = await this.repository.find(tx, listingId);
    if (!row) throw new NotFoundException(LISTING_ERRORS.LISTING_NOT_FOUND);
    const { type, brand, modelReference, lastConfirmedAt, ...fields } = row;
    const images = await this.repository.findImages(tx, listingId);
    const common = {
      ...fields,
      images: images.map(({ mediaId, keys }) => ({ mediaId, image: this.imageUrls(keys) })),
      lastConfirmedAt: lastConfirmedAt.toISOString(),
    };
    return type === 'PRODUCT'
      ? {
          ...common,
          type,
          brand,
          modelReference,
          offer: await this.repository.findProductOffer(tx, listingId),
        }
      : { ...common, type, offer: await this.repository.findServiceOffer(tx, listingId) };
  }

  private imageUrls(keys: Image | null): Image | null {
    return keys && this.storage.publicUrls(keys);
  }

  private run<T>(actor: Actor, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.db.asOrganization(actor.userId, actor.orgId, work).catch((error: unknown) => {
      if (violatedConstraint(error) === 'listings_external_ref_unique') {
        throw new ConflictException(LISTING_ERRORS.EXTERNAL_REF_TAKEN);
      }
      throw translateDatabaseError(error, LISTING_ERRORS);
    });
  }
}
