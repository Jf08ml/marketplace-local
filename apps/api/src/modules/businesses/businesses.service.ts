import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  Business,
  Coverage,
  Image,
  PrivateBaseInput,
  SaveBranchInput,
  SaveBusinessInput,
  ServiceProfile,
} from '@marketplace/contracts';
import { translateDatabaseError, violatedConstraint } from '../../common/database-error.js';
import { businessSlug } from '../../common/slug.js';
import { DatabaseService, type Transaction } from '../../database/database.service.js';
import { RateLimiter } from '../auth/index.js';
import { Storage } from '../media/index.js';
import { BUSINESS_ERRORS } from './business-errors.js';
import { BusinessesRepository, type Actor } from './businesses.repository.js';
import { ServicesRepository } from './services.repository.js';

const HOUR = 3_600_000;
const SLUG_ATTEMPTS = 4;

@Injectable()
export class BusinessesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repository: BusinessesRepository,
    private readonly services: ServicesRepository,
    private readonly limiter: RateLimiter,
    private readonly storage: Storage,
  ) {}

  async list(actor: Actor) {
    return { items: await this.run(actor, (tx) => this.repository.list(tx)) };
  }

  get(actor: Actor, businessId: string) {
    return this.run(actor, (tx) => this.require(tx, businessId));
  }

  /** Lectura de la plataforma, de cualquier organización. */
  getForPlatform(tx: Transaction, businessId: string) {
    return this.require(tx, businessId);
  }

  async create(actor: Actor, input: SaveBusinessInput): Promise<Business> {
    this.limiter.consume([{ key: `business:create:${actor.userId}`, limit: 20, windowMs: HOUR }]);
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.run(actor, async (tx) => {
          await this.checkCategories(tx, input);
          const slug = businessSlug(input.name, attempt);
          const id = await this.repository.insert(tx, actor, slug, input);
          await this.repository.replaceCategories(tx, actor, id, input);
          return this.require(tx, id);
        });
      } catch (error) {
        // El nombre lo usa otro negocio, quizá de otra organización que RLS no deja consultar.
        const taken = violatedConstraint(error) === 'businesses_slug_unique';
        if (!taken || attempt + 1 >= SLUG_ATTEMPTS) throw error;
      }
    }
  }

  update(actor: Actor, businessId: string, input: SaveBusinessInput) {
    return this.edit(actor, businessId, async (tx) => {
      await this.checkCategories(tx, input);
      await this.repository.update(tx, actor, businessId, input);
      await this.repository.replaceCategories(tx, actor, businessId, input);
    });
  }

  async archive(actor: Actor, businessId: string): Promise<void> {
    await this.run(actor, (tx) => this.repository.archive(tx, businessId));
  }

  submitVerification(actor: Actor, businessId: string) {
    return this.run(actor, async (tx) => {
      await this.repository.submitVerification(tx, businessId);
      return this.require(tx, businessId);
    });
  }

  setLogo(actor: Actor, businessId: string, mediaId: string | null) {
    return this.edit(actor, businessId, (tx) => this.repository.setLogo(tx, businessId, mediaId));
  }

  createBranch(actor: Actor, businessId: string, input: SaveBranchInput) {
    this.limiter.consume([{ key: `branch:create:${actor.userId}`, limit: 60, windowMs: HOUR }]);
    return this.edit(actor, businessId, async (tx) => {
      await this.checkPlace(tx, input.location);
      // La primera sucursal siempre es la principal.
      const isPrimary =
        input.isPrimary || (await this.repository.countBranches(tx, businessId)) === 0;
      if (isPrimary) await this.repository.clearPrimaryBranch(tx, actor, businessId);
      const id = await this.repository.insertBranch(tx, actor, businessId, input, isPrimary);
      await this.repository.saveLocation(tx, actor, businessId, id, input.location);
    });
  }

  updateBranch(actor: Actor, businessId: string, branchId: string, input: SaveBranchInput) {
    return this.edit(actor, businessId, async (tx) => {
      await this.checkPlace(tx, input.location);
      if (input.isPrimary) await this.repository.clearPrimaryBranch(tx, actor, businessId);
      const found = await this.repository.updateBranch(tx, actor, businessId, branchId, input);
      // La excepción deshace también el cambio de sucursal principal.
      if (!found) throw new NotFoundException(BUSINESS_ERRORS.BRANCH_NOT_FOUND);
      await this.repository.saveLocation(tx, actor, businessId, branchId, input.location);
    });
  }

  savePrivateBase(actor: Actor, businessId: string, input: PrivateBaseInput) {
    return this.edit(actor, businessId, async (tx) => {
      await this.checkPlace(tx, input);
      await this.repository.saveLocation(tx, actor, businessId, null, input);
    });
  }

  deletePrivateBase(actor: Actor, businessId: string) {
    return this.edit(actor, businessId, (tx) => this.repository.deletePrivateBase(tx, businessId));
  }

  saveServiceProfile(actor: Actor, businessId: string, input: ServiceProfile) {
    return this.edit(actor, businessId, async (tx) => {
      const { serviceTypeIds } = input;
      if ((await this.services.countActiveTypes(tx, serviceTypeIds)) !== serviceTypeIds.length) {
        throw new BadRequestException(BUSINESS_ERRORS.SERVICE_TYPE_NOT_FOUND);
      }
      await this.services.saveProfile(tx, actor, businessId, input);
    });
  }

  deleteServiceProfile(actor: Actor, businessId: string) {
    return this.edit(actor, businessId, (tx) => this.services.deleteProfile(tx, businessId));
  }

  saveCoverage(actor: Actor, businessId: string, input: Coverage) {
    return this.edit(actor, businessId, async (tx) => {
      await this.checkPlace(tx, input);
      await this.services.replaceCoverage(tx, actor, businessId, input);
    });
  }

  deleteCoverage(actor: Actor, businessId: string) {
    return this.edit(actor, businessId, (tx) => this.services.deleteCoverage(tx, businessId));
  }

  /** Bloquea el negocio, aplica el cambio y devuelve cómo quedó. */
  private edit(actor: Actor, businessId: string, change: (tx: Transaction) => Promise<void>) {
    return this.run(actor, async (tx) => {
      if (!(await this.repository.lock(tx, businessId))) {
        await this.require(tx, businessId);
        throw new ConflictException(BUSINESS_ERRORS.BUSINESS_ARCHIVED);
      }
      await change(tx);
      return this.require(tx, businessId);
    });
  }

  private async require(tx: Transaction, businessId: string): Promise<Business> {
    const business = await this.repository.find(tx, businessId);
    if (!business) throw new NotFoundException(BUSINESS_ERRORS.BUSINESS_NOT_FOUND);
    const { logoKeys, ...fields } = business;
    return {
      ...fields,
      logo: this.logoUrls(logoKeys),
      serviceProfile: await this.services.findProfile(tx, businessId),
      coverage: await this.services.findCoverage(tx, businessId),
    };
  }

  private logoUrls(keys: Image | null): Image | null {
    return keys && this.storage.publicUrls(keys);
  }

  private async checkCategories(tx: Transaction, input: SaveBusinessInput) {
    const ids = [input.primaryCategoryId, ...input.otherCategoryIds];
    if ((await this.repository.countActiveCategories(tx, ids)) !== ids.length) {
      throw new BadRequestException(BUSINESS_ERRORS.CATEGORY_NOT_FOUND);
    }
  }

  private async checkPlace(
    tx: Transaction,
    place: { cityId: string; neighborhoodId?: string | null; neighborhoodIds?: string[] },
  ) {
    const { cityId, neighborhoodId } = place;
    if (!(await this.repository.isActiveCity(tx, cityId))) {
      throw new BadRequestException(BUSINESS_ERRORS.CITY_NOT_FOUND);
    }
    const ids = place.neighborhoodIds ?? (neighborhoodId ? [neighborhoodId] : []);
    if (ids.length && !(await this.repository.areNeighborhoodsOf(tx, cityId, ids))) {
      throw new BadRequestException(BUSINESS_ERRORS.NEIGHBORHOOD_NOT_FOUND);
    }
  }

  private run<T>(actor: Actor, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.db.asOrganization(actor.userId, actor.orgId, work).catch((error: unknown) => {
      if (violatedConstraint(error) === 'branches_business_name_unique') {
        throw new ConflictException(BUSINESS_ERRORS.BRANCH_NAME_TAKEN);
      }
      throw translateDatabaseError(error, BUSINESS_ERRORS);
    });
  }
}
