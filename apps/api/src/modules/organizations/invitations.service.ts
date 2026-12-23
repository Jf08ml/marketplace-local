import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { CreateInvitationInput, Organization } from '@marketplace/contracts';
import { translateDatabaseError } from '../../common/database-error.js';
import { ENV, type Env } from '../../config/env.js';
import { DatabaseService } from '../../database/database.service.js';
import { hashToken, randomToken, RateLimiter } from '../auth/index.js';
import { Mailer } from '../mail/index.js';
import { invitationMail } from './invitation-mail.js';
import { InvitationsRepository } from './invitations.repository.js';
import { ORGANIZATION_ERRORS } from './organization-errors.js';

const HOUR = 3_600_000;

@Injectable()
export class InvitationsService {
  private readonly logger = new Logger(InvitationsService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly repository: InvitationsRepository,
    private readonly mailer: Mailer,
    private readonly limiter: RateLimiter,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async listPending(userId: string, orgId: string) {
    return {
      items: await this.db.asOrganization(userId, orgId, (tx) => this.repository.listPending(tx)),
    };
  }

  async create(userId: string, organization: Organization, input: CreateInvitationInput) {
    // El segundo límite protege a quien recibe: varias cuentas no pueden llenar su bandeja.
    this.limiter.consume([
      { key: `invite:user:${userId}`, limit: 20, windowMs: HOUR },
      { key: `invite:email:${input.email}`, limit: 5, windowMs: 24 * HOUR },
    ]);
    const token = randomToken();
    await this.translate(
      this.db.asOrganization(userId, organization.id, (tx) =>
        this.repository.create(tx, input, hashToken(token)),
      ),
    );
    try {
      await this.mailer.send(
        invitationMail(input.email, this.env.WEB_ORIGIN, token, organization.name, input.role),
      );
    } catch (error) {
      // Sin destinatario en el registro.
      this.logger.error(`No se pudo enviar una invitación: ${(error as Error).message}`);
      throw new ServiceUnavailableException(
        'Guardamos la invitación, pero no pudimos enviar el correo. Reenvíala en unos minutos.',
      );
    }
  }

  revoke(userId: string, orgId: string, invitationId: string) {
    return this.translate(
      this.db.asOrganization(userId, orgId, (tx) => this.repository.revoke(tx, invitationId)),
    );
  }

  async preview(token: string, ip: string) {
    this.limiter.consume([{ key: `invitation:ip:${ip}`, limit: 60, windowMs: HOUR }]);
    const invitation = await this.db.asPublic((tx) =>
      this.repository.findByToken(tx, hashToken(token)),
    );
    if (!invitation) throw new NotFoundException(ORGANIZATION_ERRORS.INVITATION_NOT_FOUND);
    return invitation;
  }

  async listReceived(userId: string) {
    return { items: await this.db.asAccount(userId, (tx) => this.repository.listReceived(tx)) };
  }

  async accept(userId: string, invitationId: string) {
    return {
      organizationId: await this.translate(
        this.db.asAccount(userId, (tx) => this.repository.accept(tx, invitationId)),
      ),
    };
  }

  private translate<T>(work: Promise<T>): Promise<T> {
    return work.catch((error: unknown) => {
      throw translateDatabaseError(error, ORGANIZATION_ERRORS);
    });
  }
}
