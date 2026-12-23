import { Injectable } from '@nestjs/common';
import type { Coverage, ServiceProfile } from '@marketplace/contracts';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Transaction } from '../../database/database.service.js';
import {
  categories,
  neighborhoods,
  serviceCoverageAreas,
  serviceProfiles,
  serviceProfileTypes,
  serviceTypes,
} from '../../database/schema/index.js';
import type { Actor } from './businesses.repository.js';

/** Perfil de servicios y cobertura. RLS limita las filas a la organización activa. */
@Injectable()
export class ServicesRepository {
  async findProfile(tx: Transaction, businessId: string): Promise<ServiceProfile | null> {
    const [row] = await tx
      .select({
        id: serviceProfiles.id,
        headline: serviceProfiles.headline,
        bio: serviceProfiles.bio,
        yearsExperience: serviceProfiles.yearsExperience,
        acceptsRequests: serviceProfiles.acceptsRequests,
        providesWarranty: serviceProfiles.providesWarranty,
      })
      .from(serviceProfiles)
      .where(eq(serviceProfiles.businessId, businessId));
    if (!row) return null;
    const { id, ...profile } = row;
    const types = await tx
      .select({ id: serviceTypes.id })
      .from(serviceProfileTypes)
      .innerJoin(serviceTypes, eq(serviceTypes.id, serviceProfileTypes.serviceTypeId))
      .innerJoin(categories, eq(categories.id, serviceTypes.categoryId))
      .where(eq(serviceProfileTypes.serviceProfileId, id))
      .orderBy(asc(categories.sortOrder), asc(serviceTypes.sortOrder), asc(serviceTypes.name));
    return { ...profile, serviceTypeIds: types.map((type) => type.id) };
  }

  async saveProfile(tx: Transaction, actor: Actor, businessId: string, input: ServiceProfile) {
    const { headline, bio, yearsExperience, acceptsRequests, providesWarranty } = input;
    const { rows } = await tx.execute<{ id: string }>(sql`
      insert into service_profiles (organization_id, business_id, headline, bio, years_experience,
        accepts_requests, provides_warranty, created_by, updated_by)
      values (${actor.orgId}, ${businessId}, ${headline}, ${bio}, ${yearsExperience},
        ${acceptsRequests}, ${providesWarranty}, ${actor.userId}, ${actor.userId})
      on conflict (business_id) do update set headline = excluded.headline, bio = excluded.bio,
        years_experience = excluded.years_experience, accepts_requests = excluded.accepts_requests,
        provides_warranty = excluded.provides_warranty, updated_by = excluded.updated_by
      returning id`);
    const profileId = rows[0]!.id;
    await tx.delete(serviceProfileTypes).where(eq(serviceProfileTypes.serviceProfileId, profileId));
    const types = input.serviceTypeIds.map((id) => sql`(${actor.orgId}, ${profileId}, ${id})`);
    await tx.execute(sql`
      insert into service_profile_types (organization_id, service_profile_id, service_type_id)
      values ${sql.join(types, sql`, `)}`);
  }

  /** Los tipos elegidos se borran en cascada. */
  async deleteProfile(tx: Transaction, businessId: string) {
    await tx.delete(serviceProfiles).where(eq(serviceProfiles.businessId, businessId));
  }

  /** Cuántos se ofrecen hoy, igual que en la vista pública: activos y de categoría activa. */
  async countActiveTypes(tx: Transaction, ids: string[]): Promise<number> {
    const rows = await tx
      .select({ id: serviceTypes.id })
      .from(serviceTypes)
      .innerJoin(categories, eq(categories.id, serviceTypes.categoryId))
      .where(
        and(
          inArray(serviceTypes.id, ids),
          eq(serviceTypes.isActive, true),
          eq(categories.isActive, true),
          sql`not exists (select 1 from categories p
            where p.id = ${categories.parentId} and not p.is_active)`,
        ),
      );
    return rows.length;
  }

  async findCoverage(tx: Transaction, businessId: string): Promise<Coverage | null> {
    const rows = await tx
      .select({
        type: serviceCoverageAreas.areaType,
        cityId: serviceCoverageAreas.cityId,
        neighborhoodId: serviceCoverageAreas.neighborhoodId,
        latitude: sql<number>`ST_Y(${serviceCoverageAreas.center}::geometry)`,
        longitude: sql<number>`ST_X(${serviceCoverageAreas.center}::geometry)`,
        radiusM: serviceCoverageAreas.radiusM,
      })
      .from(serviceCoverageAreas)
      .leftJoin(neighborhoods, eq(neighborhoods.id, serviceCoverageAreas.neighborhoodId))
      .where(eq(serviceCoverageAreas.businessId, businessId))
      .orderBy(asc(neighborhoods.name), asc(neighborhoods.id));
    const [first] = rows;
    if (!first) return null;
    const { type, cityId, latitude, longitude } = first;
    switch (type) {
      case 'CITY':
        return { type, cityId };
      case 'NEIGHBORHOOD':
        return { type, cityId, neighborhoodIds: rows.map((row) => row.neighborhoodId!) };
      case 'RADIUS':
        return { type, cityId, center: { latitude, longitude }, radiusM: first.radiusM! };
    }
  }

  async replaceCoverage(tx: Transaction, actor: Actor, businessId: string, input: Coverage) {
    await this.deleteCoverage(tx, businessId);
    const area = (neighborhoodId: string | null) => {
      const radius = input.type === 'RADIUS' ? input : null;
      const center = radius
        ? sql`ST_SetSRID(ST_MakePoint(${radius.center.longitude}, ${radius.center.latitude}), 4326)::geography`
        : sql`null`;
      return sql`(${actor.orgId}::uuid, ${businessId}::uuid, ${input.type}, ${input.cityId}::uuid,
        ${neighborhoodId}::uuid, ${center}, ${radius?.radiusM ?? null}::integer)`;
    };
    const areas = input.type === 'NEIGHBORHOOD' ? input.neighborhoodIds.map(area) : [area(null)];
    await tx.execute(sql`
      insert into service_coverage_areas (organization_id, business_id, area_type, city_id,
        neighborhood_id, center, radius_m)
      values ${sql.join(areas, sql`, `)}`);
  }

  async deleteCoverage(tx: Transaction, businessId: string) {
    await tx.delete(serviceCoverageAreas).where(eq(serviceCoverageAreas.businessId, businessId));
  }
}
