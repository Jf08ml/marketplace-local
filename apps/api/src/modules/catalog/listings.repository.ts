import { Injectable } from '@nestjs/common';
import type {
  Image,
  ListingStatus,
  ListingSummary,
  ListListingsInput,
  ProductOffer,
  ServiceOffer,
  UpdateListingInput,
} from '@marketplace/contracts';
import { and, asc, desc, eq, lt, ne, sql } from 'drizzle-orm';
import type { Transaction } from '../../database/database.service.js';
import {
  businesses,
  categories,
  listingImages,
  listings,
  mediaAssets,
  productOffers,
  serviceOffers,
  serviceTypes,
} from '../../database/schema/index.js';

export const PAGE_SIZE = 24;
const COUNTED: ListingStatus[] = ['PUBLISHED', 'PAUSED', 'PENDING_REVIEW'];

/** Quién escribe y dónde. RLS exige que coincida con el contexto de la transacción. */
export interface Actor {
  userId: string;
  orgId: string;
}

/** Lo que guarda `listings`, igual para productos y servicios. */
export interface ListingValues {
  title: string;
  description: string | null;
  externalRef: string | null;
  brand: string | null;
  modelReference: string | null;
  categoryId: string;
}

/**
 * Consultas sin filtro de organización a propósito: RLS limita las filas a la activa.
 * Los INSERT van en SQL porque Drizzle nombra todas las columnas, también `status`, y la base
 * solo concede las permitidas.
 */
@Injectable()
export class ListingsRepository {
  /** Una fila más que la página, para saber si hay otra. Las más nuevas primero (UUIDv7). */
  list(
    tx: Transaction,
    { businessId, status, cursor }: ListListingsInput,
  ): Promise<(Omit<ListingSummary, 'cover'> & { coverKeys: Image | null })[]> {
    return tx
      .select({
        id: listings.id,
        businessId: listings.businessId,
        type: listings.listingType,
        title: listings.title,
        status: listings.status,
        coverKeys: mediaAssets.variants,
        priceType: sql<
          ListingSummary['priceType']
        >`coalesce(${productOffers.priceType}, ${serviceOffers.pricingModel})`,
        priceAmount: sql<
          number | null
        >`coalesce(${productOffers.priceAmount}, ${serviceOffers.priceAmount})::float8`,
        availability: productOffers.availability,
      })
      .from(listings)
      .innerJoin(businesses, eq(businesses.id, listings.businessId))
      .leftJoin(productOffers, eq(productOffers.listingId, listings.id))
      .leftJoin(serviceOffers, eq(serviceOffers.listingId, listings.id))
      .leftJoin(
        listingImages,
        and(eq(listingImages.listingId, listings.id), eq(listingImages.position, 0)),
      )
      .leftJoin(mediaAssets, eq(mediaAssets.id, listingImages.mediaId))
      .where(
        and(
          ne(businesses.status, 'ARCHIVED'),
          status ? eq(listings.status, status) : ne(listings.status, 'ARCHIVED'),
          businessId ? eq(listings.businessId, businessId) : undefined,
          cursor ? lt(listings.id, cursor) : undefined,
        ),
      )
      .orderBy(desc(listings.id))
      .limit(PAGE_SIZE + 1);
  }

  async countUsed(tx: Transaction): Promise<number> {
    const { rows } = await tx.execute<{ used: number }>(
      sql`select app.count_listings(${sql.param(COUNTED)}::text[]) as used`,
    );
    return rows[0]!.used;
  }

  async find(tx: Transaction, listingId: string) {
    const [listing] = await tx
      .select({
        id: listings.id,
        businessId: listings.businessId,
        type: listings.listingType,
        slug: listings.slug,
        status: listings.status,
        statusReason: listings.statusReason,
        title: listings.title,
        description: listings.description,
        externalRef: listings.externalRef,
        brand: listings.brand,
        modelReference: listings.modelReference,
        categoryId: listings.categoryId,
        lastConfirmedAt: listings.lastConfirmedAt,
      })
      .from(listings)
      .where(eq(listings.id, listingId));
    return listing;
  }

  async findProductOffer(tx: Transaction, listingId: string): Promise<ProductOffer> {
    const { priceType, priceAmount, unit, availability } = productOffers;
    const [offer] = await tx
      .select({ priceType, priceAmount, unit, availability })
      .from(productOffers)
      .where(eq(productOffers.listingId, listingId));
    return offer!;
  }

  async findServiceOffer(tx: Transaction, listingId: string): Promise<ServiceOffer> {
    const { serviceTypeId, pricingModel, priceAmount, visitFeeAmount } = serviceOffers;
    const [offer] = await tx
      .select({ serviceTypeId, pricingModel, priceAmount, visitFeeAmount })
      .from(serviceOffers)
      .where(eq(serviceOffers.listingId, listingId));
    return offer!;
  }

  /** Todas las que admiten fotos, con lo mínimo para reconocerlas. */
  listForPhotos(tx: Transaction, businessId: string) {
    return tx
      .select({
        id: listings.id,
        title: listings.title,
        externalRef: listings.externalRef,
        photos: sql<number>`count(${listingImages.mediaId})::int`,
      })
      .from(listings)
      .leftJoin(listingImages, eq(listingImages.listingId, listings.id))
      .where(and(eq(listings.businessId, businessId), ne(listings.status, 'ARCHIVED')))
      .groupBy(listings.id);
  }

  findImages(tx: Transaction, listingId: string) {
    return tx
      .select({ mediaId: listingImages.mediaId, keys: mediaAssets.variants })
      .from(listingImages)
      .innerJoin(mediaAssets, eq(mediaAssets.id, listingImages.mediaId))
      .where(eq(listingImages.listingId, listingId))
      .orderBy(asc(listingImages.position));
  }

  async canAdd(tx: Transaction, businessId: string): Promise<boolean> {
    const { rows } = await tx.execute<{ allowed: boolean }>(
      sql`select app.can_add_listing(${businessId}) as allowed`,
    );
    return rows[0]!.allowed;
  }

  /** Activa, con su categoría padre activa, y que admite productos. */
  async isProductCategory(tx: Transaction, categoryId: string): Promise<boolean> {
    const { rows } = await tx.execute(sql`
      select 1 from ${categories} c left join ${categories} p on p.id = c.parent_id
      where c.id = ${categoryId} and c.is_active and (c.parent_id is null or p.is_active)
        and 'PRODUCT' = any (c.allowed_listing_types)`);
    return rows.length > 0;
  }

  async categoryOfService(tx: Transaction, serviceTypeId: string): Promise<string | undefined> {
    const [type] = await tx
      .select({ categoryId: serviceTypes.categoryId })
      .from(serviceTypes)
      .innerJoin(categories, eq(categories.id, serviceTypes.categoryId))
      .where(
        and(
          eq(serviceTypes.id, serviceTypeId),
          eq(serviceTypes.isActive, true),
          eq(categories.isActive, true),
        ),
      );
    return type?.categoryId;
  }

  async insert(
    tx: Transaction,
    { orgId, userId }: Actor,
    businessId: string,
    type: UpdateListingInput['type'],
    slug: string,
    values: ListingValues,
  ): Promise<string> {
    const { rows } = await tx.execute<{ id: string }>(sql`
      insert into listings (organization_id, business_id, listing_type, category_id, external_ref,
        title, slug, description, brand, model_reference, created_by, updated_by)
      values (${orgId}, ${businessId}, ${type}, ${values.categoryId}, ${values.externalRef},
        ${values.title}, ${slug}, ${values.description}, ${values.brand},
        ${values.modelReference}, ${userId}, ${userId})
      returning id`);
    return rows[0]!.id;
  }

  /** Bloquea la fila. Falso si no se puede editar: ajena, archivada o sin permiso. */
  async lock(tx: Transaction, listingId: string): Promise<boolean> {
    const rows = await tx
      .select({ id: listings.id })
      .from(listings)
      .where(eq(listings.id, listingId))
      .for('update');
    return rows.length > 0;
  }

  async update(tx: Transaction, { userId }: Actor, listingId: string, values: ListingValues) {
    await tx
      .update(listings)
      .set({ ...values, updatedBy: userId })
      .where(eq(listings.id, listingId));
  }

  /** El negocio informa precio y disponibilidad: se guardan con la fecha de hoy. */
  async saveProductOffer(tx: Transaction, actor: Actor, listingId: string, offer: ProductOffer) {
    const { priceType, priceAmount, unit, availability } = offer;
    const confirmed = sql`case when ${availability} = 'UNKNOWN' then null else now() end`;
    await tx.execute(sql`
      insert into product_offers (organization_id, listing_id, price_type, price_amount, unit,
        availability, availability_confirmed_at, created_by, updated_by)
      values (${actor.orgId}, ${listingId}, ${priceType}, ${priceAmount}, ${unit},
        ${availability}, ${confirmed}, ${actor.userId}, ${actor.userId})
      on conflict on constraint product_offers_listing_branch_unique do update
      set price_type = excluded.price_type, price_amount = excluded.price_amount,
        unit = excluded.unit, availability = excluded.availability,
        availability_confirmed_at = excluded.availability_confirmed_at,
        updated_by = excluded.updated_by`);
    await this.touchConfirmed(tx, actor, listingId);
  }

  async saveServiceOffer(tx: Transaction, actor: Actor, listingId: string, offer: ServiceOffer) {
    const { serviceTypeId, pricingModel, priceAmount, visitFeeAmount } = offer;
    await tx.execute(sql`
      insert into service_offers (organization_id, listing_id, service_type_id, pricing_model,
        price_amount, visit_fee_amount, created_by, updated_by)
      values (${actor.orgId}, ${listingId}, ${serviceTypeId}, ${pricingModel}, ${priceAmount},
        ${visitFeeAmount}, ${actor.userId}, ${actor.userId})
      on conflict (listing_id) do update
      set service_type_id = excluded.service_type_id, pricing_model = excluded.pricing_model,
        price_amount = excluded.price_amount, visit_fee_amount = excluded.visit_fee_amount,
        updated_by = excluded.updated_by`);
    await this.touchConfirmed(tx, actor, listingId);
  }

  private async touchConfirmed(tx: Transaction, { userId }: Actor, listingId: string) {
    await tx.execute(sql`
      update listings set last_confirmed_at = now(), updated_by = ${userId}
      where id = ${listingId}`);
  }

  async setImages(tx: Transaction, listingId: string, mediaIds: string[]) {
    await tx.execute(
      sql`select app.set_listing_images(${listingId}, ${sql.param(mediaIds)}::uuid[])`,
    );
  }

  async transition(tx: Transaction, listingId: string, action: 'PUBLISH' | 'PAUSE' | 'ARCHIVE') {
    await tx.execute(sql`select app.transition_listing(${listingId}, ${action})`);
  }
}
