import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  IMPORT_COLUMNS,
  type ConfirmImportInput,
  type CreateImportInput,
  type ImportJob,
  type ImportList,
  type ImportRowList,
  type ListImportRowsInput,
} from '@marketplace/contracts';
import { translateDatabaseError, violatedConstraint } from '../../common/database-error.js';
import { DatabaseService, type Transaction } from '../../database/database.service.js';
import { RateLimiter } from '../auth/index.js';
import { errorReport } from './error-report.js';
import { IMPORT_ERRORS } from './import-errors.js';
import { ImportsRepository, ROWS_PAGE_SIZE } from './imports.repository.js';
import { xlsxTemplate } from './template.js';

const HOUR = 3_600_000;

interface Actor {
  userId: string;
  orgId: string;
}

@Injectable()
export class ImportsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repository: ImportsRepository,
    private readonly limiter: RateLimiter,
  ) {}

  list(actor: Actor): Promise<ImportList> {
    return this.run(actor, async (tx) => {
      const jobs = await this.repository.list(tx);
      return { items: jobs.map((job) => ({ ...job, createdAt: job.createdAt.toISOString() })) };
    });
  }

  create(actor: Actor, { businessId, mediaId }: CreateImportInput): Promise<ImportJob> {
    this.limiter.consume([{ key: `import:create:${actor.userId}`, limit: 30, windowMs: HOUR }]);
    return this.run(actor, async (tx) =>
      this.require(tx, await this.repository.create(tx, businessId, mediaId)),
    );
  }

  get(actor: Actor, importId: string): Promise<ImportJob> {
    return this.run(actor, (tx) => this.require(tx, importId));
  }

  cancel(actor: Actor, importId: string): Promise<ImportJob> {
    return this.run(actor, async (tx) => {
      await this.repository.cancel(tx, importId);
      return this.require(tx, importId);
    });
  }

  confirm(actor: Actor, importId: string, input: ConfirmImportInput): Promise<ImportJob> {
    return this.run(actor, async (tx) => {
      await this.repository.confirm(tx, importId, input);
      return this.require(tx, importId);
    });
  }

  errors(actor: Actor, importId: string): Promise<Buffer> {
    return this.run(actor, async (tx) => {
      if (!(await this.repository.find(tx, importId))) {
        throw new NotFoundException(IMPORT_ERRORS.IMPORT_NOT_FOUND);
      }
      return errorReport(await this.repository.errorReport(tx, importId));
    });
  }

  rows(actor: Actor, importId: string, input: ListImportRowsInput): Promise<ImportRowList> {
    return this.run(actor, async (tx) => {
      if (!(await this.repository.find(tx, importId))) {
        throw new NotFoundException(IMPORT_ERRORS.IMPORT_NOT_FOUND);
      }
      const rows = await this.repository.rows(tx, importId, input);
      const page = rows.slice(0, ROWS_PAGE_SIZE);
      const errors = page.length
        ? await this.repository.errorsOf(
            tx,
            page.map(({ id }) => id),
          )
        : [];
      const byRow = Map.groupBy(errors, ({ rowId }) => rowId);
      return {
        items: page.map(({ id, ...row }) => ({
          ...row,
          errors: (byRow.get(id) ?? []).map(({ column, message, receivedValue }) => ({
            column,
            message,
            receivedValue,
          })),
        })),
        nextCursor: rows.length > ROWS_PAGE_SIZE ? page.at(-1)!.rowNumber : null,
      };
    });
  }

  async template(): Promise<Buffer> {
    return xlsxTemplate(await this.db.asPublic((tx) => this.repository.productCategories(tx)));
  }

  private async require(tx: Transaction, importId: string): Promise<ImportJob> {
    const job = await this.repository.find(tx, importId);
    if (!job) throw new NotFoundException(IMPORT_ERRORS.IMPORT_NOT_FOUND);
    const { columnMapping, fileSha256, createdAt, ...fields } = job;
    return {
      ...fields,
      createdAt: createdAt.toISOString(),
      columns: IMPORT_COLUMNS.flatMap((column) => {
        const header = columnMapping[column];
        return header === undefined ? [] : [{ column, header }];
      }),
      ...(await this.repository.countGroups(tx, importId)),
      notices: await this.repository.notices(tx, importId),
      repeatedFile:
        fileSha256 !== null &&
        (await this.repository.wasImported(tx, job.businessId, fileSha256, importId)),
    };
  }

  private run<T>({ userId, orgId }: Actor, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.db.asOrganization(userId, orgId, work).catch((error: unknown) => {
      if (violatedConstraint(error) === 'import_jobs_running_unique') {
        throw new ConflictException(IMPORT_ERRORS.IMPORT_RUNNING);
      }
      throw translateDatabaseError(error, IMPORT_ERRORS);
    });
  }
}
