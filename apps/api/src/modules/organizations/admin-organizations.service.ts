import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { CreateAssistedOrganizationInput, ListingLimitInput } from '@marketplace/contracts';
import { translateDatabaseError } from '../../common/database-error.js';
import { ENV, type Env } from '../../config/env.js';
import { DatabaseService, type Transaction } from '../../database/database.service.js';
import { hashToken, randomToken, RateLimiter } from '../auth/index.js';
import { Mailer } from '../mail/index.js';
import { AdminOrganizationsRepository } from './admin-organizations.repository.js';
import { invitationMail } from './invitation-mail.js';
import { ORGANIZATION_ERRORS } from './organization-errors.js';

const DAY = 24 * 3_600_000;

@Injectable()
export class AdminOrganizationsService {
  private readonly logger = new Logger(AdminOrganizationsService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly repository: AdminOrganizationsRepository,
    private readonly mailer: Mailer,
    private readonly limiter: RateLimiter,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async list(userId: string, search?: string) {
    return { items: await this.run(userId, (tx) => this.repository.list(tx, search)) };
  }

  get(userId: string, id: string) {
    return this.run(userId, (tx) => this.require(tx, id));
  }

  create(userId: string, input: CreateAssistedOrganizationInput) {
    return this.run(userId, async (tx) =>
      this.require(tx, await this.repository.create(tx, input)),
    );
  }

  async inviteOwner(userId: string, id: string, email: string) {
    // La misma cuenta por destinatario que las invitaciones al equipo.
    this.limiter.consume([{ key: `invite:email:${email}`, limit: 5, windowMs: DAY }]);
    const token = randomToken();
    const name = await this.run(userId, (tx) =>
      this.repository.inviteOwner(tx, id, email, hashToken(token)),
    );
    try {
      await this.mailer.send(invitationMail(email, this.env.WEB_ORIGIN, token, name, 'OWNER'));
    } catch (error) {
      // Sin destinatario en el registro.
      this.logger.error(`No se pudo enviar una invitación: ${(error as Error).message}`);
      throw new ServiceUnavailableException(
        'Guardamos la invitación, pero no pudimos enviar el correo. Envíala de nuevo en unos minutos.',
      );
    }
  }

  async setListingLimit(userId: string, id: string, input: ListingLimitInput) {
    await this.run(userId, (tx) => this.repository.setListingLimit(tx, id, input));
  }

  readLegalInfo(userId: string, id: string, reason: string) {
    return this.run(userId, (tx) => this.repository.readLegalInfo(tx, id, reason));
  }

  private async require(tx: Transaction, id: string) {
    const organization = await this.repository.find(tx, id);
    if (!organization) throw new NotFoundException(ORGANIZATION_ERRORS.ORGANIZATION_NOT_FOUND);
    return organization;
  }

  private run<T>(userId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.db.asPlatform(userId, work).catch((error: unknown) => {
      throw translateDatabaseError(error, ORGANIZATION_ERRORS);
    });
  }
}
