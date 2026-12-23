// Solo tipos: así el navegador no carga Zod.
import type { Branch, Business, BusinessLocation, OpeningHours } from '@marketplace/contracts';

export const STATUS_LABELS: Record<Business['status'], string> = {
  DRAFT: 'Borrador',
  PENDING_VERIFICATION: 'En verificación',
  ACTIVE: 'Activo',
  REJECTED: 'Rechazado',
  SUSPENDED: 'Suspendido',
  ARCHIVED: 'Archivado',
};

export const BRANCH_STATUS_LABELS: Record<Branch['status'], string> = {
  ACTIVE: 'Activa',
  INACTIVE: 'Inactiva',
};

type Visibility = BusinessLocation['visibility'];
export const VISIBILITY: Record<Visibility, { label: string; effect: string }> = {
  PUBLIC: {
    label: 'Pública',
    effect: 'La gente verá la dirección y el punto exacto en el mapa.',
  },
  APPROXIMATE: {
    label: 'Aproximada',
    effect: 'La gente verá solo el barrio. No guardamos la dirección ni el punto.',
  },
  HIDDEN: {
    label: 'Oculta',
    effect: 'La gente no verá ninguna ubicación. No guardamos el barrio ni la dirección.',
  },
};

export const DAYS: { id: keyof OpeningHours; label: string }[] = [
  { id: 'mon', label: 'Lunes' },
  { id: 'tue', label: 'Martes' },
  { id: 'wed', label: 'Miércoles' },
  { id: 'thu', label: 'Jueves' },
  { id: 'fri', label: 'Viernes' },
  { id: 'sat', label: 'Sábado' },
  { id: 'sun', label: 'Domingo' },
];
