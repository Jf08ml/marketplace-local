import { Injectable } from '@nestjs/common';
import type { SearchListingsInput, SearchResults } from '@marketplace/contracts';
import { sql, type SQL } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service.js';
import { PAGE_SIZE, PublicListingsService } from '../catalog/index.js';

interface Term {
  /** Como suena, para comparar con el texto preparado. */
  word: string;
  /** Consulta de PostgreSQL con sus sinónimos. */
  query: string;
  fuzzy: boolean;
}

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
      const { rows: terms } = await tx.execute<Term & Record<string, unknown>>(
        sql`select word, query, fuzzy from pub.search_terms(${input.q})`,
      );
      if (!terms.length) return { items: [], nextCursor: null };
      await tx.execute(
        sql`select set_config('pg_trgm.word_similarity_threshold', ${String(SIMILARITY)}, true)`,
      );
      const { rows } = await tx.execute<{ id: string; score: string }>(this.query(terms, input));
      const page = rows.slice(0, PAGE_SIZE);
      const last = page.at(-1);
      return {
        items: await this.listings.cards(
          tx,
          page.map(({ id }) => id),
        ),
        nextCursor: rows.length > PAGE_SIZE ? `${last!.score}_${last!.id}` : null,
      };
    });
  }

  /**
   * Puntaje: qué parte de las palabras aparece, dónde (el título pesa más), y un poco la
   * disponibilidad que informa el negocio, lo completa que está la ficha y si es reciente.
   */
  private query(terms: Term[], input: SearchListingsInput): SQL {
    const exact = (term: Term) => sql`d.search_vector @@ ${term.query}::tsquery`;
    const near = (term: Term) => sql`${term.word} <% d.normalized_text`;
    const matches = terms.map((term) =>
      term.fuzzy ? sql`(${exact(term)} or ${near(term)})` : exact(term),
    );
    const points = terms.map((term) =>
      term.fuzzy
        ? sql`case when ${exact(term)} then 1 when ${near(term)}
            then ${FUZZY_WEIGHT}::real * word_similarity(${term.word}, d.normalized_text)
            else 0 end`
        : sql`(${exact(term)})::int`,
    );
    const all = terms.map(({ query }) => `(${query})`).join(' | ');
    const [score, id] = input.cursor?.split('_') ?? [];
    return sql`
      select id, score::text from (
        select d.listing_id as id, round((
          (${sql.join(points, sql` + `)})::float8 / ${terms.length}::int
          + 0.5 * ts_rank(d.search_vector, ${all}::tsquery, 1)
          + case p.availability when 'IN_STOCK' then 0.05 when 'ON_REQUEST' then 0.03
              when 'OUT_OF_STOCK' then 0 else 0.02 end
          + 0.05 * d.quality_score
          + case when d.last_confirmed_at > current_date - 90 then 0.03 else 0 end
        )::numeric, 6) as score
        from pub.listing_search_documents d
        left join pub.product_offers p on p.listing_id = d.listing_id
        left join pub.service_offers s on s.listing_id = d.listing_id
        where (${sql.join(matches, sql` or `)})
          and ${sql.join(
            matches.map((match) => sql`(${match})::int`),
            sql` + `,
          )} >= ${Math.ceil(terms.length * REQUIRED)}
          ${sql.join(filters(input), sql` `)}
      ) found
      ${score ? sql`where (score, id) < (${score}::numeric, ${id}::uuid)` : sql``}
      order by score desc, id desc limit ${PAGE_SIZE + 1}`;
  }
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
