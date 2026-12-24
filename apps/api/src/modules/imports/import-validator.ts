import { createHash } from 'node:crypto';
import { Injectable, Module, type OnModuleInit } from '@nestjs/common';
import {
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
  type ImportColumn,
  type ImportFailure,
  type ImportFormat,
} from '@marketplace/contracts';
import { sql } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service.js';
import { JobRegistry, type Job } from '../jobs/index.js';
import { Storage, StorageModule } from '../media/index.js';
import { findHeader } from './columns.js';
import { detectFormat, readRows } from './read-file.js';
import { ImportFileError } from './table.js';
import {
  checkRows,
  decideRows,
  type DecidedRow,
  type ImportCategory,
  type RowMatch,
} from './validate-rows.js';

const CLEANUP_MS = 5 * 60_000;

interface Started {
  pending: boolean;
  storageKey: string | null;
  categories: ImportCategory[];
}

interface Result {
  failureCode: ImportFailure | null;
  format: ImportFormat | null;
  sha256: string | null;
  columns: Partial<Record<ImportColumn, string>>;
  ignoredColumns: string[];
  notices: { column: ImportColumn | null; code: string; message: string }[];
  rows: DecidedRow[];
}

/** Parte del worker: guarda la vista previa y, una vez confirmada, importa sus filas. */
@Injectable()
export class ImportValidator implements OnModuleInit {
  constructor(
    private readonly db: DatabaseService,
    private readonly storage: Storage,
    private readonly registry: JobRegistry,
  ) {}

  onModuleInit(): void {
    // Sin almacenamiento, las tareas esperan en la cola.
    if (!this.storage.configured) return;
    this.registry.register('imports.validate', (job, signal) => this.validate(job, signal));
    this.registry.register('imports.run', (job, signal) => this.importRows(job, signal));
    this.registry.registerPeriodic(CLEANUP_MS, () => this.clean());
  }

  async clean(): Promise<void> {
    await this.db.asQueue((tx) => tx.execute(sql`select app.clean_imports()`));
  }

  /** De a 100 filas por transacción. Si se interrumpe, el reintento sigue con las que faltan. */
  async importRows(job: Job, signal: AbortSignal): Promise<void> {
    let more = true;
    while (more) {
      signal.throwIfAborted();
      const { rows } = await this.db.asJob(job.id, (tx) =>
        tx.execute<{ more: boolean }>(sql`select app.import_block() as more`),
      );
      more = rows[0]!.more;
    }
  }

  async validate(job: Job, signal: AbortSignal): Promise<void> {
    const started = await this.db.asJob(
      job.id,
      async (tx) =>
        (await tx.execute<{ started: Started | null }>(sql`select app.start_import() as started`))
          .rows[0]!.started,
    );
    if (!started) return;
    if (started.pending) {
      const result = await this.read(job, started, signal);
      signal.throwIfAborted();
      await this.db.asJob(job.id, (tx) =>
        tx.execute(sql`select app.finish_import(${JSON.stringify(result)}::jsonb)`),
      );
    }
    // Al final y también en un reintento: ya no hace falta y puede traer costos o proveedores.
    if (started.storageKey) await this.storage.deletePrivate(started.storageKey);
  }

  /** Un archivo inservible es un resultado, no una tarea fallida: reintentar no lo arregla. */
  private async read(job: Job, started: Started, signal: AbortSignal): Promise<Result> {
    const result: Result = {
      failureCode: null,
      format: null,
      sha256: null,
      columns: {},
      ignoredColumns: [],
      notices: [],
      rows: [],
    };
    try {
      const input =
        started.storageKey &&
        (await this.storage.readPrivate(started.storageKey, MAX_IMPORT_BYTES));
      if (!input) throw new ImportFileError('FILE_MISSING');
      if (input === 'too-large') throw new ImportFileError('TOO_LARGE');
      result.sha256 = createHash('sha256').update(input).digest('hex');
      result.format = detectFormat(input);
      const rows = await readRows(input, result.format, signal);
      const header = findHeader(rows);
      result.columns = header.titles;
      result.ignoredColumns = header.ignored;
      const products = rows.slice(header.row + 1);
      if (!products.length) throw new ImportFileError('EMPTY');
      if (products.length > MAX_IMPORT_ROWS) throw new ImportFileError('TOO_MANY_ROWS');

      const checked = checkRows(products, header, started.categories);
      if (checked.some((row) => row.numericCode)) {
        result.notices.push({
          column: 'codigo',
          code: 'NUMERIC_CODE',
          message:
            'Excel guardó algunos códigos como números. Si empezaban por cero, lo perdieron: 00123 quedó como 123. Para conservarlo, dale formato de texto a la columna.',
        });
      }
      result.rows = decideRows(checked, await this.match(job, checked));
      if (result.rows.every((row) => row.errors.length)) result.failureCode = 'NO_VALID_ROWS';
    } catch (error) {
      if (!(error instanceof ImportFileError)) throw error;
      result.failureCode = error.code;
      if (error.detail) {
        result.notices.push({ column: null, code: error.code, message: error.detail });
      }
    }
    return result;
  }

  private async match(job: Job, rows: ReturnType<typeof checkRows>) {
    const items = rows.map(({ rowNumber, externalRef, data }) => ({
      rowNumber,
      externalRef,
      title: data.title,
      brand: data.brand,
      modelReference: data.modelReference,
      unit: data.unit ?? 'UNIT',
    }));
    const found = await this.db.asJob(
      job.id,
      async (tx) =>
        (
          await tx.execute<RowMatch & { rowNumber: number } & Record<string, unknown>>(sql`
            select row_number as "rowNumber", fingerprint, listing_id as "listingId",
              listing_type as "listingType", listing_status as "listingStatus",
              similar_any as "similarAny", similar_without_code as "similarWithoutCode"
            from app.match_import_rows(${JSON.stringify(items)}::jsonb)`)
        ).rows,
    );
    return new Map(found.map((row) => [row.rowNumber, row as RowMatch]));
  }
}

/** Lo que necesita el worker aparte: ni sesiones ni rutas. */
@Module({ imports: [StorageModule], providers: [ImportValidator] })
export class ImportWorkerModule {}
