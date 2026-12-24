import { Injectable } from '@nestjs/common';
import type { CreateSynonymInput, Synonym } from '@marketplace/contracts';
import { asc, sql, type SQL } from 'drizzle-orm';
import { translateDatabaseError } from '../../common/database-error.js';
import { DatabaseService } from '../../database/database.service.js';
import { searchSynonyms } from '../../database/schema/index.js';

/** Textos para los códigos de la migración 0028. */
const SYNONYM_ERRORS = {
  PLATFORM_REQUIRED: 'Tu cuenta no administra la plataforma.',
  SYNONYM_INVALID: 'Escribe dos expresiones distintas, de una a tres palabras cada una.',
  SYNONYM_EXISTS: 'Ese sinónimo ya existe.',
  SYNONYM_NOT_FOUND: 'No encontramos el sinónimo.',
};

@Injectable()
export class SynonymsService {
  constructor(private readonly db: DatabaseService) {}

  list(userId: string): Promise<Synonym[]> {
    const { id, term, expansion, twoWay } = searchSynonyms;
    return this.db.asPlatform(userId, (tx) =>
      tx
        .select({ id, term, expansion, twoWay })
        .from(searchSynonyms)
        .orderBy(asc(term), asc(expansion)),
    );
  }

  add(userId: string, { term, expansion, twoWay }: CreateSynonymInput) {
    return this.run(userId, sql`select app.add_synonym(${term}, ${expansion}, ${twoWay})`);
  }

  remove(userId: string, synonymId: string) {
    return this.run(userId, sql`select app.remove_synonym(${synonymId})`);
  }

  private async run(userId: string, statement: SQL): Promise<void> {
    try {
      await this.db.asPlatform(userId, (tx) => tx.execute(statement));
    } catch (error) {
      throw translateDatabaseError(error, SYNONYM_ERRORS);
    }
  }
}
