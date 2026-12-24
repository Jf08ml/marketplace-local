import { Injectable } from '@nestjs/common';
import type {
  Branch,
  Business,
  BusinessLocation,
  BusinessSummary,
  Image,
  LocationInput,
  SaveBranchInput,
  SaveBusinessInput,
} from '@marketplace/contracts';
import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Transaction } from '../../database/database.service.js';
import {
  branches,
  businessCategories,
  businesses,
  businessLocations,
  businessVerifications,
  categories,
  cities,
  mediaAssets,
  neighborhoods,
} from '../../database/schema/index.js';

/** Los servicios y la cobertura los añade `ServicesRepository`. */
export type BusinessBase = Omit<Business, 'serviceProfile' | 'coverage' | 'logo'> & {
  /** Claves de los tres tamaños. */
  logoKeys: Image | null;
};

/** Quién escribe y dónde. RLS exige que coincida con el contexto de la transacción. */
export interface Actor {
  userId: string;
  orgId: string;
}

const summary = {
  id: businesses.id,
  name: businesses.name,
  slug: businesses.slug,
  status: businesses.status,
};

const businessValues = ({ name, description, whatsappPhone, publicPhone }: SaveBusinessInput) => ({
  name,
  description,
  whatsappPhone,
  publicPhone,
});

const branchValues = ({ name, phone, whatsappPhone, openingHours, status }: SaveBranchInput) => ({
  name,
  phone,
  whatsappPhone,
  openingHours,
  status,
});

/**
 * Consultas sin filtro de organización a propósito: RLS limita las filas a la activa.
 * Los INSERT van en SQL porque Drizzle nombra todas las columnas, también `status`, y la base
 * solo concede las permitidas.
 */
@Injectable()
export class BusinessesRepository {
  list(tx: Transaction): Promise<BusinessSummary[]> {
    return tx
      .select(summary)
      .from(businesses)
      .where(ne(businesses.status, 'ARCHIVED'))
      .orderBy(asc(businesses.name), asc(businesses.id));
  }

  async find(tx: Transaction, businessId: string): Promise<BusinessBase | undefined> {
    const [business] = await tx
      .select({
        ...summary,
        statusReason: businesses.statusReason,
        description: businesses.description,
        whatsappPhone: businesses.whatsappPhone,
        publicPhone: businesses.publicPhone,
        logoKeys: mediaAssets.variants,
        verifiedAt: businesses.verifiedAt,
      })
      .from(businesses)
      .leftJoin(mediaAssets, eq(mediaAssets.id, businesses.logoMediaId))
      .where(eq(businesses.id, businessId));
    if (!business) return undefined;

    const chosen = await tx
      .select({ id: businessCategories.categoryId, isPrimary: businessCategories.isPrimary })
      .from(businessCategories)
      .innerJoin(categories, eq(categories.id, businessCategories.categoryId))
      .where(eq(businessCategories.businessId, businessId))
      .orderBy(asc(categories.sortOrder), asc(categories.name));
    const branchRows = await tx
      .select({
        id: branches.id,
        name: branches.name,
        phone: branches.phone,
        whatsappPhone: branches.whatsappPhone,
        openingHours: branches.openingHours,
        isPrimary: branches.isPrimary,
        status: branches.status,
      })
      .from(branches)
      .where(eq(branches.businessId, businessId))
      .orderBy(desc(branches.isPrimary), asc(branches.name));
    const locationRows = await tx
      .select({
        branchId: businessLocations.branchId,
        cityId: businessLocations.cityId,
        neighborhoodId: businessLocations.neighborhoodId,
        address: businessLocations.address,
        addressNotes: businessLocations.addressNotes,
        latitude: sql<number | null>`ST_Y(${businessLocations.position}::geometry)`,
        longitude: sql<number | null>`ST_X(${businessLocations.position}::geometry)`,
        visibility: businessLocations.visibility,
      })
      .from(businessLocations)
      .where(eq(businessLocations.businessId, businessId));

    const { status, messageToBusiness: message } = businessVerifications;
    const [verification] = await tx
      .select({ status, message })
      .from(businessVerifications)
      .where(eq(businessVerifications.businessId, businessId))
      .orderBy(desc(businessVerifications.id))
      .limit(1);

    const locations = new Map<string | null, BusinessLocation>(
      locationRows.map(({ branchId, latitude, longitude, ...location }) => [
        branchId,
        {
          ...location,
          position: latitude === null || longitude === null ? null : { latitude, longitude },
        },
      ]),
    );
    return {
      ...business,
      verifiedAt: business.verifiedAt?.toISOString() ?? null,
      verification: verification ?? null,
      primaryCategoryId: chosen.find((category) => category.isPrimary)!.id,
      otherCategoryIds: chosen.filter((category) => !category.isPrimary).map(({ id }) => id),
      branches: branchRows.map((branch): Branch => ({
        ...branch,
        location: locations.get(branch.id)!,
      })),
      privateBase: locations.get(null) ?? null,
    };
  }

  /**
   * Bloquea el negocio mientras se edita: dos cambios simultáneos no dejan dos sucursales
   * principales ni categorías mezcladas. Vacío si no existe, es ajeno o está archivado.
   */
  async lock(tx: Transaction, businessId: string): Promise<boolean> {
    const rows = await tx
      .select({ id: businesses.id })
      .from(businesses)
      .where(eq(businesses.id, businessId))
      .for('update');
    return rows.length > 0;
  }

  async insert(tx: Transaction, actor: Actor, slug: string, input: SaveBusinessInput) {
    const { name, description, whatsappPhone, publicPhone } = input;
    const { rows } = await tx.execute<{ id: string }>(sql`
      insert into businesses (organization_id, name, slug, description, whatsapp_phone, public_phone,
        created_by, updated_by)
      values (${actor.orgId}, ${name}, ${slug}, ${description}, ${whatsappPhone}, ${publicPhone},
        ${actor.userId}, ${actor.userId})
      returning id`);
    return rows[0]!.id;
  }

  async update(tx: Transaction, actor: Actor, businessId: string, input: SaveBusinessInput) {
    await tx
      .update(businesses)
      .set({ ...businessValues(input), updatedBy: actor.userId })
      .where(eq(businesses.id, businessId));
  }

  async archive(tx: Transaction, businessId: string) {
    await tx.execute(sql`select app.archive_business(${businessId})`);
  }

  async submitVerification(tx: Transaction, businessId: string) {
    await tx.execute(sql`select app.submit_verification(${businessId})`);
  }

  /** Nulo quita el logo. */
  async setLogo(tx: Transaction, businessId: string, mediaId: string | null) {
    await tx.execute(sql`select app.set_business_logo(${businessId}, ${mediaId})`);
  }

  /** Cuántas de estas categorías están activas, igual que en la vista pública. */
  async countActiveCategories(tx: Transaction, ids: string[]): Promise<number> {
    const parent = alias(categories, 'parent');
    const rows = await tx
      .select({ id: categories.id })
      .from(categories)
      .leftJoin(parent, eq(parent.id, categories.parentId))
      .where(
        and(
          inArray(categories.id, ids),
          eq(categories.isActive, true),
          or(isNull(categories.parentId), eq(parent.isActive, true)),
        ),
      );
    return rows.length;
  }

  async replaceCategories(
    tx: Transaction,
    actor: Actor,
    businessId: string,
    { primaryCategoryId, otherCategoryIds }: SaveBusinessInput,
  ) {
    await tx.delete(businessCategories).where(eq(businessCategories.businessId, businessId));
    const rows = [primaryCategoryId, ...otherCategoryIds].map(
      (categoryId, index) => sql`(${actor.orgId}, ${businessId}, ${categoryId}, ${index === 0})`,
    );
    await tx.execute(sql`
      insert into business_categories (organization_id, business_id, category_id, is_primary)
      values ${sql.join(rows, sql`, `)}`);
  }

  async countBranches(tx: Transaction, businessId: string): Promise<number> {
    return tx.$count(branches, eq(branches.businessId, businessId));
  }

  async clearPrimaryBranch(tx: Transaction, actor: Actor, businessId: string) {
    await tx
      .update(branches)
      .set({ isPrimary: false, updatedBy: actor.userId })
      .where(and(eq(branches.businessId, businessId), eq(branches.isPrimary, true)));
  }

  async insertBranch(
    tx: Transaction,
    actor: Actor,
    businessId: string,
    input: SaveBranchInput,
    isPrimary: boolean,
  ): Promise<string> {
    const { name, phone, whatsappPhone, openingHours, status } = input;
    const { rows } = await tx.execute<{ id: string }>(sql`
      insert into branches (organization_id, business_id, name, phone, whatsapp_phone, opening_hours,
        is_primary, status, created_by, updated_by)
      values (${actor.orgId}, ${businessId}, ${name}, ${phone}, ${whatsappPhone},
        ${openingHours && JSON.stringify(openingHours)}, ${isPrimary}, ${status},
        ${actor.userId}, ${actor.userId})
      returning id`);
    return rows[0]!.id;
  }

  /** `false` si la sucursal no es de ese negocio. */
  async updateBranch(
    tx: Transaction,
    actor: Actor,
    businessId: string,
    branchId: string,
    input: SaveBranchInput,
  ): Promise<boolean> {
    const rows = await tx
      .update(branches)
      .set({
        ...branchValues(input),
        ...(input.isPrimary && { isPrimary: true }),
        updatedBy: actor.userId,
      })
      .where(and(eq(branches.id, branchId), eq(branches.businessId, businessId)))
      .returning({ id: branches.id });
    return rows.length > 0;
  }

  async isActiveCity(tx: Transaction, cityId: string): Promise<boolean> {
    const rows = await tx
      .select({ id: cities.id })
      .from(cities)
      .where(and(eq(cities.id, cityId), eq(cities.isActive, true)));
    return rows.length > 0;
  }

  /** Si todos los barrios, sin repetir, son de la ciudad. */
  async areNeighborhoodsOf(tx: Transaction, cityId: string, ids: string[]): Promise<boolean> {
    const found = await tx.$count(
      neighborhoods,
      and(inArray(neighborhoods.id, ids), eq(neighborhoods.cityId, cityId)),
    );
    return found === ids.length;
  }

  /** `branchId` nulo es la base privada. */
  async saveLocation(
    tx: Transaction,
    actor: Actor,
    businessId: string,
    branchId: string | null,
    { position, ...location }: LocationInput,
  ) {
    const point = position
      ? sql`ST_SetSRID(ST_MakePoint(${position.longitude}, ${position.latitude}), 4326)::geography`
      : sql`null`;
    const updated = await tx
      .update(businessLocations)
      .set({ ...location, position: point })
      .where(
        and(
          eq(businessLocations.businessId, businessId),
          branchId ? eq(businessLocations.branchId, branchId) : isNull(businessLocations.branchId),
        ),
      )
      .returning({ id: businessLocations.id });
    // El negocio está bloqueado: nadie más puede insertarla entre las dos sentencias.
    if (!updated.length) {
      const { cityId, neighborhoodId, address, addressNotes, visibility } = location;
      await tx.execute(sql`
        insert into business_locations (organization_id, business_id, branch_id, city_id,
          neighborhood_id, address, address_notes, position, visibility)
        values (${actor.orgId}, ${businessId}, ${branchId}, ${cityId}, ${neighborhoodId},
          ${address}, ${addressNotes}, ${point}, ${visibility})`);
    }
  }

  async deletePrivateBase(tx: Transaction, businessId: string) {
    await tx
      .delete(businessLocations)
      .where(and(eq(businessLocations.businessId, businessId), isNull(businessLocations.branchId)));
  }
}
