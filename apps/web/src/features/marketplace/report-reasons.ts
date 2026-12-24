// Solo tipos: así el navegador no carga Zod.
import type { CreateReportInput } from '@marketplace/contracts';

export const REPORT_REASON_LABELS: Record<CreateReportInput['reason'], string> = {
  FALSE_INFO: 'Información falsa o desactualizada',
  FRAUD: 'Posible engaño o estafa',
  PROHIBITED: 'Producto o servicio prohibido',
  OFFENSIVE: 'Contenido ofensivo',
  DUPLICATE: 'Está repetido',
  OTHER: 'Otro motivo',
};
