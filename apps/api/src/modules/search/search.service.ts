import { Injectable } from '@nestjs/common';
import type {
  NearbyResults,
  SearchListingsInput,
  SearchNearbyInput,
  SearchResults,
  SearchSites,
  SearchSitesInput,
} from '@marketplace/contracts';
import { sql, type SQL } from 'drizzle-orm';
import { DatabaseService, type Transaction } from '../../database/database.service.js';
import { PAGE_SIZE, PublicListingsService } from '../catalog/index.js';

interface Term {
  /** Como suena, para comparar con el texto preparado. */
  word: string;
  /** Consulta de PostgreSQL con sus sinónimos. */
  query: string;
  fuzzy: boolean;
}

type Nearby = Pick<SearchNearbyInput, 'city' | 'near' | 'radiusKm' | 'order'>;
type SearchInput = SearchListingsInput & Partial<Nearby>;
interface Found {
  id: string;
  score: string;
  distance: number | null;
  approximate: boolean | null;
  coverage: 'COVERED' | 'ASK' | null;
}
type Site = SearchSites['sites'][number];
/** Sin sede visible, el punto sale con coordenadas nulas. */
type SiteRow = Omit<Site, 'position' | 'approximate'> & {
  position: { latitude: number | null; longitude: number | null };
  approximate: boolean | null;
};

/** Publicaciones que se tienen en cuenta en el mapa, y cuántas se nombran por negocio. */
const MAP_LISTINGS = 100;
const SITE_LISTINGS = 3;
/** Lo que suma estar al lado. Menos que una palabra encontrada, para no tapar lo que se buscó. */
const NEAR_WEIGHT = 0.3;

/** Parecido mínimo de una palabra mal escrita, y cuánto vale frente a una exacta. */
const SIMILARITY = 0.6;
const FUZZY_WEIGHT = 0.6;
/** Parte de las palabras que debe tener un resultado: con 3 bastan 2; con 2, las dos. */
const REQUIRED = 0.6;

@Injectable()
export class SearchService {
  constructor(
    private readonly db: DatabaseService,
    private readonly listings: PublicListingsService,
  ) {}

  find(input: SearchListingsInput): Promise<SearchResults> {
    return this.db.asPublic(async (tx) => {
      const { rows, nextCursor } = await this.page(tx, input);
      const cards = await this.listings.cards(
        tx,
        rows.map(({ id }) => id),
      );
      return { items: cards.map(({ card }) => card), nextCursor };
    });
  }

  findNearby(input: SearchNearbyInput): Promise<NearbyResults> {
    return this.db.asPublic(async (tx) => {
      const { rows, nextCursor } = await this.page(tx, input);
      const near = new Map(rows.map((row) => [row.id, row]));
      const cards = await this.listings.cards(
        tx,
        rows.map(({ id }) => id),
      );
      return {
        items: cards.map(({ id, card }) => {
          const { distance, approximate, coverage } = near.get(id)!;
          return {
            ...card,
            near: {
              distanceM: distance === null ? null : Math.max(100, Math.round(distance / 100) * 100),
              approximate: distance !== null && approximate === true,
              coverage,
            },
          };
        }),
        nextCursor,
        hasDistances: await this.hasOrigin(tx, input),
      };
    });
  }

  sites(input: SearchSitesInput): Promise<SearchSites> {
    return this.db.asPublic(async (tx) => {
      const found = await this.rank(tx, input, MAP_LISTINGS);
      const ids = found.map(({ id }) => id);
      const { rows } = await tx.execute<SiteRow & Record<string, unknown>>(sql`
        with found as (
          select l.business_id, l.slug, l.title, f.position
          from unnest(${sql.param(ids)}::uuid[]) with ordinality f(id, position)
          join pub.listings l on l.id = f.id
        ), ${input.near ? sql`${origin(input)},` : sql``} places as (
          select l.business_id, r.name as branch, l.position, l.visibility
          from pub.business_locations l
          join pub.cities c on c.id = l.city_id and c.slug = ${input.city}
          left join pub.branches r on r.id = l.branch_id
          where l.position is not null ${
            input.near
              ? sql`and exists (select 1 from origin o where o.point is null
                  or st_dwithin(l.position, o.point, ${input.radiusKm * 1000}))`
              : sql``
          }
        )
        select json_build_object('name', b.name, 'slug', b.slug) as business, s.branch,
          json_build_object('latitude', st_y(s.position::geometry),
            'longitude', st_x(s.position::geometry)) as position,
          s.visibility = 'APPROXIMATE' as approximate, x.listings, x.total
        from (select business_id, count(*)::int as total, min(position) as first,
            (json_agg(json_build_object('title', title, 'slug', slug) order by position)) as listings
          from found group by business_id) x
        join pub.businesses b on b.id = x.business_id
        left join places s on s.business_id = x.business_id
        order by x.first, s.branch`);
      return {
        sites: rows.flatMap(({ position, listings, ...site }) =>
          position.latitude === null
            ? []
            : [
                {
                  ...site,
                  position,
                  approximate: site.approximate === true,
                  listings: listings.slice(0, SITE_LISTINGS),
                },
              ],
        ) as SearchSites['sites'],
        withoutSite: rows.reduce(
          (sum, { position, total }) => sum + (position.latitude === null ? total : 0),
          0,
        ),
      };
    });
  }

  private async page(tx: Transaction, input: SearchInput) {
    const found = await this.rank(tx, input, PAGE_SIZE + 1);
    const rows = found.slice(0, PAGE_SIZE);
    const last = rows.at(-1);
    return {
      rows,
      nextCursor: found.length > PAGE_SIZE ? `${last!.score}_${last!.id}` : null,
    };
  }

  private async rank(tx: Transaction, input: SearchInput, limit: number): Promise<Found[]> {
    const { rows: terms } = await tx.execute<Term & Record<string, unknown>>(
      sql`select word, query, fuzzy from pub.search_terms(${input.q})`,
    );
    if (!terms.length) return [];
    await tx.execute(
      sql`select set_config('pg_trgm.word_similarity_threshold', ${String(SIMILARITY)}, true)`,
    );
    const { rows } = await tx.execute<Found & Record<string, unknown>>(
      this.query(terms, input, limit),
    );
    return rows;
  }

  /** Un barrio puede no tener centro todavía. */
  private async hasOrigin(tx: Transaction, input: SearchNearbyInput): Promise<boolean> {
    const { rows } = await tx.execute<{ known: boolean }>(
      sql`with ${origin(input)} select exists (select 1 from origin where point is not null) as known`,
    );
    return rows[0]!.known;
  }

  /**
   * Puntaje: qué parte de las palabras aparece, dónde (el título pesa más), y un poco la
   * disponibilidad que informa el negocio, lo completa que está la ficha y si es reciente.
   */
  private query(terms: Term[], input: SearchInput, limit: number): SQL {
    const exact = (term: Term) => sql`d.search_vector @@ ${term.query}::tsquery`;
    const similar = (term: Term) => sql`${term.word} <% d.normalized_text`;
    const matches = terms.map((term) =>
      term.fuzzy ? sql`(${exact(term)} or ${similar(term)})` : exact(term),
    );
    const points = terms.map((term) =>
      term.fuzzy
        ? sql`case when ${exact(term)} then 1 when ${similar(term)}
            then ${FUZZY_WEIGHT}::real * word_similarity(${term.word}, d.normalized_text)
            else 0 end`
        : sql`(${exact(term)})::int`,
    );
    const all = terms.map(({ query }) => `(${query})`).join(' | ');
    const [score, id] = input.cursor?.split('_') ?? [];
    const near = input.near ? nearby(input) : null;
    const relevance = sql`(
          (${sql.join(points, sql` + `)})::float8 / ${terms.length}::int
          + 0.5 * ts_rank(d.search_vector, ${all}::tsquery, 1)
          + case p.availability when 'IN_STOCK' then 0.05 when 'ON_REQUEST' then 0.03
              when 'OUT_OF_STOCK' then 0 else 0.02 end
          + 0.05 * d.quality_score
          + case when d.last_confirmed_at > current_date - 90 then 0.03 else 0 end)`;
    return sql`
      ${near ? sql`with ${near.tables}` : sql``}
      select id, score::text, distance, approximate, coverage from (
        select d.listing_id as id, round((${near ? near.score(relevance) : relevance})::numeric, 6) as score,
          ${near ? near.columns : sql`null::float8 as distance, null::boolean as approximate, null::text as coverage`}
        from pub.listing_search_documents d
        left join pub.product_offers p on p.listing_id = d.listing_id
        left join pub.service_offers s on s.listing_id = d.listing_id
        ${near ? near.joins : sql``}
        where (${sql.join(matches, sql` or `)})
          and ${sql.join(
            matches.map((match) => sql`(${match})::int`),
            sql` + `,
          )} >= ${Math.ceil(terms.length * REQUIRED)}
          ${sql.join(filters(input), sql` `)} ${near ? near.filter : sql``}
      ) found
      ${score ? sql`where (found.score, id) < (${score}::numeric, ${id}::uuid)` : sql``}
      order by found.score desc, id desc limit ${limit}`;
  }
}

/** Tabla `origin`: el punto desde el que se mide y, si se eligió, su barrio. */
function origin({ near, city }: Partial<Nearby>): SQL {
  if (near && 'latitude' in near) {
    return sql`origin as (select null::uuid as neighborhood_id,
      st_setsrid(st_makepoint(${near.longitude}, ${near.latitude}), 4326)::geography as point)`;
  }
  return sql`origin as (select n.id as neighborhood_id, n.center as point
    from pub.neighborhoods n join pub.cities c on c.id = n.city_id
    where n.slug = ${near!.neighborhood} and c.slug = ${city})`;
}

/**
 * Cercanía, solo con lo que el negocio muestra. Un radio de cobertura nunca se compara con el
 * punto: responder «llega o no» a muchos puntos permitiría deducir su centro, que puede ser la casa
 * de un técnico. Aparece igual para cualquier punto de la ciudad, como algo por preguntar.
 */
function nearby(input: Partial<Nearby>) {
  const radius = input.radiusKm! * 1000;
  // Con el punto exacto no se sabe el barrio: una cobertura por barrios también queda por preguntar.
  const tables = sql`${origin(input)}, places as materialized (
      select l.business_id, min(st_distance(l.position, o.point)) as distance,
        (array_agg(l.visibility = 'APPROXIMATE'
          order by st_distance(l.position, o.point) nulls last))[1] as approximate,
        coalesce(bool_or(l.neighborhood_id = o.neighborhood_id), false) as here
      from pub.business_locations l
      join pub.cities c on c.id = l.city_id and c.slug = ${input.city}
      cross join origin o group by l.business_id
    ), covers as materialized (
      select a.business_id, case
          when bool_or(a.area_type = 'CITY' or a.neighborhood_id = o.neighborhood_id) then 'COVERED'
          when bool_or(a.area_type = 'RADIUS' or o.neighborhood_id is null) then 'ASK'
        end as coverage
      from pub.service_coverage_areas a
      join pub.cities c on c.id = a.city_id and c.slug = ${input.city}
      cross join origin o group by a.business_id
    )`;
  const coverage = sql`case when d.listing_type = 'SERVICE' then v.coverage end`;
  return {
    tables,
    joins: sql`left join places n on n.business_id = d.business_id
      left join covers v on v.business_id = d.business_id`,
    columns: sql`n.distance, n.approximate, ${coverage} as coverage`,
    filter: sql`and (n.distance <= ${radius} or n.here or ${coverage} is not null)`,
    score: (relevance: SQL) =>
      input.order === 'DISTANCE'
        ? // El orden es descendente. Lo que no tiene distancia va al final, por relevancia.
          sql`coalesce(100 - least(n.distance / 1000, 98), ${relevance} / 10)`
        : sql`${relevance} + ${NEAR_WEIGHT}::float8 * case
            when n.distance is not null then greatest(0, 1 - n.distance / ${radius}::float8)
            when n.here then 1 when ${coverage} = 'COVERED' then 0.5 else 0 end`,
  };
}

function filters(input: SearchListingsInput): SQL[] {
  const { city, category, type, minPrice, maxPrice, availability, neighborhood } = input;
  const price = sql`coalesce(p.price_amount, s.price_amount)`;
  return [
    sql`and exists (select 1 from pub.business_cities bc
      join pub.cities c on c.id = bc.city_id and c.is_active
      where bc.business_id = d.business_id and c.slug = ${city})`,
    ...(category
      ? [
          sql`and exists (select 1 from pub.categories c
            left join pub.categories parent on parent.id = c.parent_id
            where c.id = d.category_id and ${category} in (c.slug, parent.slug))`,
        ]
      : []),
    ...(type ? [sql`and d.listing_type = ${type}`] : []),
    ...(minPrice === undefined ? [] : [sql`and ${price} >= ${minPrice}`]),
    ...(maxPrice === undefined ? [] : [sql`and ${price} <= ${maxPrice}`]),
    ...(availability ? [sql`and p.availability = ${availability}`] : []),
    // Un radio de cobertura no cuenta: decir si llega al barrio ayudaría a ubicar su centro.
    ...(neighborhood
      ? [
          sql`and exists (select 1 from pub.neighborhoods n join pub.cities c on c.id = n.city_id
            where n.slug = ${neighborhood} and c.slug = ${city} and (
              exists (select 1 from pub.business_locations l
                where l.business_id = d.business_id and l.neighborhood_id = n.id)
              or exists (select 1 from pub.service_coverage_areas a
                where a.business_id = d.business_id and (a.neighborhood_id = n.id
                  or (a.area_type = 'CITY' and a.city_id = n.city_id)))))`,
        ]
      : []),
  ];
}
