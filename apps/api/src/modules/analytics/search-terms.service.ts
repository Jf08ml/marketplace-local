import { Injectable } from '@nestjs/common';
import type { ReviewSearchTermInput, SearchTerm, SearchTermList } from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import { translateDatabaseError } from '../../common/database-error.js';
import { DatabaseService } from '../../database/database.service.js';

const TERM_ERRORS = {
  PLATFORM_REQUIRED: 'Tu cuenta no administra la plataforma.',
  TERM_NOT_FOUND: 'Esa búsqueda ya no está en la lista.',
};

type Row = Omit<SearchTerm, 'lastSearchedAt'> & { lastSearchedAt: string | Date };

@Injectable()
export class SearchTermsService {
  constructor(private readonly db: DatabaseService) {}

  async list(userId: string, reviewed: boolean): Promise<SearchTermList> {
    try {
      return await this.db.asPlatform(userId, async (tx) => {
        const { rows } = await tx.execute<Row & Record<string, unknown>>(sql`
          select term, example, searches, last_searched_at as "lastSearchedAt", classification,
            notes from app.empty_search_terms() where (classification is not null) = ${reviewed}
          order by searches desc, last_searched_at desc, term limit 50`);
        const { rows: totals } = await tx.execute<{ pending: number }>(sql`
          select count(*)::int as pending from app.empty_search_terms()
          where classification is null and searches >= 2`);
        return {
          items: rows.map((row) => ({
            ...row,
            lastSearchedAt: new Date(row.lastSearchedAt).toISOString(),
          })),
          pendingRepeated: totals[0]!.pending,
        };
      });
    } catch (error) {
      throw translateDatabaseError(error, TERM_ERRORS);
    }
  }

  async review(userId: string, { term, classification, notes }: ReviewSearchTermInput) {
    try {
      await this.db.asPlatform(userId, (tx) =>
        tx.execute(sql`select app.review_search_term(${term}, ${classification}, ${notes})`),
      );
    } catch (error) {
      throw translateDatabaseError(error, TERM_ERRORS);
    }
  }
}
