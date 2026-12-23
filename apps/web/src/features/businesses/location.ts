import type { BusinessLocation } from '@marketplace/contracts';

/** Lo que se escribe en pantalla: se conserva al cambiar de visibilidad, hasta guardar. */
export interface LocationDraft {
  visibility: BusinessLocation['visibility'];
  cityId: string;
  neighborhoodId: string;
  address: string;
  addressNotes: string;
  position: BusinessLocation['position'];
}

export function toDraft(
  location: BusinessLocation | null | undefined,
  defaults: Pick<LocationDraft, 'visibility' | 'cityId'>,
): LocationDraft {
  return {
    visibility: location?.visibility ?? defaults.visibility,
    cityId: location?.cityId ?? defaults.cityId,
    neighborhoodId: location?.neighborhoodId ?? '',
    address: location?.address ?? '',
    addressNotes: location?.addressNotes ?? '',
    position: location?.position ?? null,
  };
}

/**
 * Solo se envía lo que la visibilidad elegida necesita. Al ocultar una ubicación se borran la
 * dirección y el punto que hubiera: lo que no se guarda no se puede filtrar.
 */
export function toLocation(draft: LocationDraft): BusinessLocation {
  const { visibility, cityId } = draft;
  const isPublic = visibility === 'PUBLIC';
  return {
    visibility,
    cityId,
    neighborhoodId: visibility === 'HIDDEN' ? null : draft.neighborhoodId || null,
    address: isPublic ? draft.address.trim() || null : null,
    addressNotes: isPublic ? draft.addressNotes.trim() || null : null,
    position: isPublic ? draft.position : null,
  };
}
