import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateReportInput,
  ModerateInput,
  ModerationHistory,
  ModerationTarget,
  Report,
  ReportDecision,
  ReportList,
  ReportSummary,
} from '@marketplace/contracts';
import { translateDatabaseError } from '../../common/database-error.js';
import { ENV, type Env } from '../../config/env.js';
import { DatabaseService, type Transaction } from '../../database/database.service.js';
import { RateLimiter } from '../auth/index.js';
import { Mailer } from '../mail/index.js';
import { MODERATION_ERRORS } from './moderation-errors.js';
import { notifyOwners } from './notify-owners.js';
import { ReportsRepository } from './reports.repository.js';
import { suspensionMail } from './suspension-mail.js';

const DAY = 24 * 3_600_000;
type Row = NonNullable<Awaited<ReturnType<ReportsRepository['find']>>>;

const summary = ({ id, status, reason, createdAt, listing, ...row }: Row): ReportSummary => ({
  id,
  status,
  reason,
  createdAt: createdAt.toISOString(),
  listing,
  business: row.business,
  organization: row.organization,
});

@Injectable()
export class ReportsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repository: ReportsRepository,
    private readonly limiter: RateLimiter,
    private readonly mailer: Mailer,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async create(userId: string, input: CreateReportInput) {
    this.limiter.consume([{ key: `report:${userId}`, limit: 20, windowMs: DAY }]);
    await this.db
      .asAccount(userId, (tx) => this.repository.create(tx, input))
      .catch((error: unknown) => {
        throw translateDatabaseError(error, MODERATION_ERRORS);
      });
  }

  async list(userId: string): Promise<ReportList> {
    const rows = await this.run(userId, (tx) => this.repository.listOpen(tx));
    return { items: rows.map(summary) };
  }

  get(userId: string, id: string): Promise<Report> {
    return this.run(userId, async (tx) => {
      const report = await this.repository.find(tx, id);
      if (!report) throw new NotFoundException(MODERATION_ERRORS.REPORT_NOT_FOUND);
      const others = await this.repository.listOthers(tx, report);
      return {
        ...summary(report),
        details: report.details,
        others: others.map((other) => ({ ...other, createdAt: other.createdAt.toISOString() })),
      };
    });
  }

  async take(userId: string, id: string) {
    await this.run(userId, (tx) => this.repository.take(tx, id));
  }

  async decide(userId: string, id: string, input: ReportDecision) {
    const owners = await this.run(userId, (tx) => this.repository.decide(tx, id, input));
    // Desestimar no se avisa: el negocio no supo del reporte.
    if (input.decision === 'DISMISS') return { notified: false };
    return this.notify(owners, input.target, { action: 'SUSPEND', reason: input.reason });
  }

  async moderate(userId: string, type: ModerationTarget, id: string, input: ModerateInput) {
    const owners = await this.run(userId, (tx) => this.repository.moderate(tx, type, id, input));
    return this.notify(owners, type, input);
  }

  async history(
    userId: string,
    type: 'LISTING' | 'ORGANIZATION',
    id: string,
  ): Promise<ModerationHistory> {
    const rows = await this.run(userId, (tx) => this.repository.history(tx, userId, type, id));
    return {
      items: rows.map(({ type, name, createdAt, ...row }) => ({
        ...row,
        target: { type, name },
        createdAt: createdAt.toISOString(),
      })),
    };
  }

  private notify(
    owners: { email: string; name: string }[],
    type: ModerationTarget,
    input: ModerateInput,
  ) {
    return notifyOwners(
      this.mailer,
      owners.map(({ email, name }) =>
        suspensionMail(email, this.env.WEB_ORIGIN, type, name, input),
      ),
    );
  }

  private run<T>(userId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.db.asPlatform(userId, work).catch((error: unknown) => {
      throw translateDatabaseError(error, MODERATION_ERRORS);
    });
  }
}
