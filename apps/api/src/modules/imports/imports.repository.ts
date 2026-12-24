import { Injectable } from '@nestjs/common';
import type { ImportRowGroup, ListImportRowsInput } from '@marketplace/contracts';
import {
  and,
  arrayContains,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  ne,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { Transaction } from '../../database/database.service.js';
import { publicCategories } from '../../database/public-views.js';
import { importErrors, importJobRows, importJobs } from '../../database/schema/index.js';

export const ROWS_PAGE_SIZE = 50;
const LIST_SIZE = 20;

const summary = {
  id: importJobs.id,
  businessId: importJobs.businessId,
  fileName: importJobs.fileName,
  format: importJobs.format,
  status: importJobs.status,
  totalRows: importJobs.totalRows,
  validRows: importJobs.validRows,
  invalidRows: importJobs.invalidRows,
  createdAt: importJobs.createdAt,
};

const { operation, skipReason, status } = importJobRows;
const GROUPS: Record<ImportRowGroup, SQL> = {
  CREATE: eq(operation, 'CREATE'),
  UPDATE: eq(operation, 'UPDATE'),
  SKIP: sql`${skipReason} is not null`,
  INVALID: eq(status, 'INVALID'),
};

/** Sin filtro de organización a propósito: RLS limita las filas a la activa. */
@Injectable()
export class ImportsRepository {
  async create(tx: Transaction, businessId: string, mediaId: string): Promise<string> {
    const { rows } = await tx.execute<{ id: string }>(
      sql`select app.create_import(${businessId}, ${mediaId}) as id`,
    );
    return rows[0]!.id;
  }

  async cancel(tx: Transaction, importId: string) {
    await tx.execute(sql`select app.cancel_import(${importId})`);
  }

  list(tx: Transaction) {
    return tx.select(summary).from(importJobs).orderBy(desc(importJobs.id)).limit(LIST_SIZE);
  }

  async find(tx: Transaction, importId: string) {
    const [job] = await tx
      .select({
        ...summary,
        failureCode: importJobs.failureCode,
        columnMapping: importJobs.columnMapping,
        ignoredColumns: importJobs.ignoredColumns,
        fileSha256: importJobs.fileSha256,
      })
      .from(importJobs)
      .where(eq(importJobs.id, importId));
    return job;
  }

  async wasImported(tx: Transaction, businessId: string, sha256: string, importId: string) {
    const rows = await tx
      .select({ id: importJobs.id })
      .from(importJobs)
      .where(
        and(
          eq(importJobs.businessId, businessId),
          eq(importJobs.fileSha256, sha256),
          ne(importJobs.id, importId),
          inArray(importJobs.status, ['COMPLETED', 'COMPLETED_WITH_ERRORS']),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  async countGroups(tx: Transaction, importId: string) {
    const count = (group: ImportRowGroup) =>
      sql<number>`(count(*) filter (where ${GROUPS[group]}))::integer`;
    const [counts] = await tx
      .select({ toCreate: count('CREATE'), toUpdate: count('UPDATE'), toSkip: count('SKIP') })
      .from(importJobRows)
      .where(eq(importJobRows.importJobId, importId));
    return counts!;
  }

  async notices(tx: Transaction, importId: string): Promise<string[]> {
    const rows = await tx
      .select({ message: importErrors.message })
      .from(importErrors)
      .where(and(eq(importErrors.importJobId, importId), isNull(importErrors.importJobRowId)))
      .orderBy(asc(importErrors.id));
    return rows.map(({ message }) => message);
  }

  /** Una fila más que la página, para saber si hay otra. */
  rows(tx: Transaction, importId: string, { group, cursor }: ListImportRowsInput) {
    return tx
      .select({
        id: importJobRows.id,
        rowNumber: importJobRows.rowNumber,
        status: importJobRows.status,
        operation: importJobRows.operation,
        skipReason: importJobRows.skipReason,
        listingId: importJobRows.listingId,
        values: importJobRows.rawData,
      })
      .from(importJobRows)
      .where(
        and(
          eq(importJobRows.importJobId, importId),
          group && GROUPS[group],
          cursor ? gt(importJobRows.rowNumber, cursor) : undefined,
        ),
      )
      .orderBy(asc(importJobRows.rowNumber))
      .limit(ROWS_PAGE_SIZE + 1);
  }

  errorsOf(tx: Transaction, rowIds: string[]) {
    return tx
      .select({
        rowId: importErrors.importJobRowId,
        column: importErrors.columnName,
        message: importErrors.message,
        receivedValue: importErrors.receivedValue,
      })
      .from(importErrors)
      .where(inArray(importErrors.importJobRowId, rowIds))
      .orderBy(asc(importErrors.id));
  }

  /** Nombres que acepta la columna `categoria`. */
  async productCategories(tx: Transaction): Promise<string[]> {
    const rows = await tx
      .select({ name: publicCategories.name })
      .from(publicCategories)
      .where(arrayContains(publicCategories.allowedListingTypes, ['PRODUCT']))
      .orderBy(asc(publicCategories.sortOrder), asc(publicCategories.name));
    return rows.map(({ name }) => name);
  }
}
