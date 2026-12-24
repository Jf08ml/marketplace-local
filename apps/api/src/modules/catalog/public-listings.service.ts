import { Injectable } from '@nestjs/common';
import type {
  Image,
  ListPublicListingsInput,
  PublicListing,
  PublicListingCard,
  PublicListingList,
  PublicPages,
} from '@marketplace/contracts';
import { sql, type SQL } from 'drizzle-orm';
import { DatabaseService, type Transaction } from '../../database/database.service.js';
import { PublicBusinessesService } from '../businesses/index.js';
import { Storage } from '../media/index.js';
import { PAGE_SIZE } from './listings.repository.js';

type Distribute<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type ListingRow = Distribute<PublicListing, 'images' | 'business'> & {
  images: Image[];
  businessSlug: string;
};
type CardRow = PublicListingCard & { cover: Image | null; id: string };

/** Límite del protocolo por archivo: 50.000 direcciones entre todas. */
const MAX_PAGES = 20_000;

/** Lectura de publicaciones para cualquier visitante, solo con las vistas `pub`. */
@Injectable()
export class PublicListingsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly businesses: PublicBusinessesService,
    private readonly storage: Storage,
  ) {}

  find(slug: string): Promise<PublicListing | null> {
    return this.db.asPublic(async (tx) => {
      const { rows } = await tx.execute<ListingRow & Record<string, unknown>>(sql`
        select l.slug, l.listing_type as "type", l.title, l.description, l.brand,
          l.model_reference as "modelReference", l.last_confirmed_at as "lastConfirmedAt",
          b.slug as "businessSlug", t.name as "serviceType",
          json_build_object('name', c.name, 'slug', c.slug) as "category",
          (select coalesce(json_agg(i.variants order by i.position), '[]')
           from pub.listing_images i where i.listing_id = l.id) as "images",
          case when l.listing_type = 'PRODUCT'
            then json_build_object('priceType', p.price_type, 'priceAmount', p.price_amount,
              'unit', p.unit, 'availability', p.availability)
            else json_build_object('pricingModel', s.pricing_model, 'priceAmount', s.price_amount,
              'visitFeeAmount', s.visit_fee_amount) end as "offer"
        from pub.listings l
        join pub.businesses b on b.id = l.business_id
        join pub.categories c on c.id = l.category_id
        left join pub.product_offers p on p.listing_id = l.id
        left join pub.service_offers s on s.listing_id = l.id
        left join pub.service_types t on t.id = s.service_type_id
        where l.slug = ${slug}`);
      const [row] = rows;
      if (!row) return null;
      const { businessSlug, images, ...listing } = row;
      const business = await this.businesses.find(tx, businessSlug);
      if (!business) return null;
      return {
        ...listing,
        lastConfirmedAt: new Date(listing.lastConfirmedAt).toISOString(),
        images: images.map((keys) => this.storage.publicUrls(keys)).filter((urls) => urls !== null),
        business,
      };
    });
  }

  /** Una fila más que la página, para saber si hay otra. Las más nuevas primero (UUIDv7). */
  list(input: ListPublicListingsInput): Promise<PublicListingList> {
    const filter =
      'business' in input
        ? sql`b.slug = ${input.business}`
        : sql`exists (select 1 from pub.categories c
              left join pub.categories parent on parent.id = c.parent_id
              where c.id = l.category_id and ${input.category} in (c.slug, parent.slug))
            and exists (select 1 from pub.business_cities bc join pub.cities city
              on city.id = bc.city_id and city.is_active
              where bc.business_id = b.id and city.slug = ${input.city})`;
    return this.db.asPublic(async (tx) => {
      const rows = await this.selectCards(
        tx,
        sql`${filter} ${input.cursor ? sql`and l.id < ${input.cursor}` : sql``}
          order by l.id desc limit ${PAGE_SIZE + 1}`,
      );
      const page = rows.slice(0, PAGE_SIZE);
      return {
        items: page.map(({ card }) => card),
        nextCursor: rows.length > PAGE_SIZE ? page.at(-1)!.id : null,
      };
    });
  }

  /** Las indicadas, en ese orden. Omite la que haya dejado de ser pública. */
  async cards(tx: Transaction, ids: string[]): Promise<{ id: string; card: PublicListingCard }[]> {
    const rows = await this.selectCards(tx, sql`l.id = any(${sql.param(ids)}::uuid[])`);
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  private async selectCards(tx: Transaction, where: SQL) {
    const { rows } = await tx.execute<CardRow & Record<string, unknown>>(sql`
      select l.id, l.slug, l.listing_type as "type", l.title, i.variants as "cover",
        coalesce(p.price_type, s.pricing_model) as "priceType",
        coalesce(p.price_amount, s.price_amount)::float8 as "priceAmount", p.availability,
        json_build_object('name', b.name, 'slug', b.slug, 'verified', b.is_verified) as "business"
      from pub.listings l
      join pub.businesses b on b.id = l.business_id
      left join pub.product_offers p on p.listing_id = l.id
      left join pub.service_offers s on s.listing_id = l.id
      left join pub.listing_images i on i.listing_id = l.id and i.position = 0
      where ${where}`);
    return rows.map(({ id, cover, ...card }) => ({
      id,
      card: { ...card, cover: cover && this.storage.publicUrls(cover) } as PublicListingCard,
    }));
  }

  /** Una categoría aparece solo si tiene publicaciones en esa ciudad, propias o de sus hijas. */
  pages(): Promise<PublicPages> {
    return this.db.asPublic(async (tx) => {
      const { rows } = await tx.execute<PublicPages & Record<string, unknown>>(sql`
        select
          array(select slug from pub.businesses order by id desc limit ${MAX_PAGES}) as "businesses",
          array(select slug from pub.listings order by id desc limit ${MAX_PAGES}) as "listings",
          (select coalesce(json_agg(json_build_object('city', x.city, 'category', x.category)
             order by x.city, x.category), '[]')
           from (select distinct city.slug as city, shown.slug as category
             from pub.listings l
             join pub.business_cities bc on bc.business_id = l.business_id
             join pub.cities city on city.id = bc.city_id and city.is_active
             join pub.categories c on c.id = l.category_id
             join pub.categories shown on shown.id in (c.id, c.parent_id)) x) as "categories"`);
      return rows[0]!;
    });
  }
}
