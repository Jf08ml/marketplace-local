import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateOrganizationInput,
  OrganizationRole,
  SaveLegalInfoInput,
} from '@marketplace/contracts';
import { translateDatabaseError } from '../../common/database-error.js';
import { DatabaseService } from '../../database/database.service.js';
import { RateLimiter } from '../auth/index.js';
import { ORGANIZATION_ERRORS } from './organization-errors.js';
import { OrganizationsRepository } from './organizations.repository.js';

const HOUR = 3_600_000;

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repository: OrganizationsRepository,
    private readonly limiter: RateLimiter,
  ) {}

  async listOwn(userId: string) {
    return { items: await this.db.asAccount(userId, (tx) => this.repository.listOwn(tx)) };
  }

  findCurrent(userId: string, orgId: string) {
    return this.db.asOrganization(userId, orgId, (tx) => this.repository.findCurrent(tx, userId));
  }

  async create(userId: string, input: CreateOrganizationInput) {
    // Limita también el uso del alta para averiguar qué documentos están registrados.
    this.limiter.consume([{ key: `org:create:${userId}`, limit: 10, windowMs: HOUR }]);
    const id = await this.translate(
      this.db.asAccount(userId, (tx) => this.repository.create(tx, input)),
    );
    return (await this.findCurrent(userId, id))!;
  }

  async legalInfo(userId: string, orgId: string) {
    const info = await this.db.asOrganization(userId, orgId, (tx) =>
      this.repository.findLegalInfo(tx),
    );
    if (!info) throw new NotFoundException('La organización no tiene datos legales.');
    return info;
  }

  async saveLegalInfo(userId: string, orgId: string, input: SaveLegalInfoInput) {
    // El mismo límite que el alta: también permitiría averiguar documentos registrados.
    this.limiter.consume([{ key: `org:create:${userId}`, limit: 10, windowMs: HOUR }]);
    await this.translate(
      this.db.asOrganization(userId, orgId, (tx) => this.repository.saveLegalInfo(tx, input)),
    );
    return this.legalInfo(userId, orgId);
  }

  async listMembers(userId: string, orgId: string) {
    return {
      items: await this.db.asOrganization(userId, orgId, (tx) => this.repository.listMembers(tx)),
    };
  }

  changeRole(userId: string, orgId: string, memberId: string, role: OrganizationRole) {
    return this.translate(
      this.db.asOrganization(userId, orgId, (tx) => this.repository.changeRole(tx, memberId, role)),
    );
  }

  revokeMember(userId: string, orgId: string, memberId: string) {
    return this.translate(
      this.db.asOrganization(userId, orgId, (tx) => this.repository.revokeMember(tx, memberId)),
    );
  }

  leave(userId: string, orgId: string) {
    return this.translate(this.db.asOrganization(userId, orgId, (tx) => this.repository.leave(tx)));
  }

  private translate<T>(work: Promise<T>): Promise<T> {
    return work.catch((error: unknown) => {
      throw translateDatabaseError(error, ORGANIZATION_ERRORS);
    });
  }
}
