// Solo tipos: así el navegador no carga Zod.
import type {
  ListingStatus,
  ListingSummary,
  ProductOffer,
  ServiceOffer,
} from '@marketplace/contracts';

export const TYPE_LABELS: Record<ListingSummary['type'], string> = {
  PRODUCT: 'Producto',
  SERVICE: 'Servicio',
};

export const STATUS_LABELS: Record<ListingStatus, string> = {
  DRAFT: 'Borrador',
  PENDING_REVIEW: 'En revisión',
  PUBLISHED: 'Publicada',
  PAUSED: 'Pausada',
  REJECTED: 'Rechazada',
  SUSPENDED: 'Suspendida',
  ARCHIVED: 'Archivada',
};
export const statusTone = (status: ListingStatus) =>
  status === 'PUBLISHED'
    ? 'brand'
    : status === 'REJECTED' || status === 'SUSPENDED'
      ? 'warning'
      : 'neutral';

export const AVAILABILITY_LABELS: Record<ProductOffer['availability'], string> = {
  IN_STOCK: 'Disponible',
  ON_REQUEST: 'Por encargo',
  OUT_OF_STOCK: 'Agotado',
  UNKNOWN: 'Sin informar',
};

export const UNIT_LABELS: Record<ProductOffer['unit'], string> = {
  UNIT: 'Unidad',
  METER: 'Metro',
  KG: 'Kilo',
  BOX: 'Caja',
  PACK: 'Paquete',
  OTHER: 'Otra',
};

export const PRICE_TYPE_LABELS: Record<ProductOffer['priceType'], string> = {
  FIXED: 'Precio fijo',
  FROM: 'Desde un valor',
  ON_REQUEST: 'A consultar',
};

export const PRICING_MODEL_LABELS: Record<ServiceOffer['pricingModel'], string> = {
  FIXED: 'Precio fijo',
  FROM: 'Desde un valor',
  HOURLY: 'Por hora',
  QUOTE: 'Según cotización',
};
