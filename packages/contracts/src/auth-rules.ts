// Reglas sin dependencias: las usa también el navegador sin cargar Zod.
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Versiones de los textos legales. Son borradores hasta la revisión legal pendiente;
 * al publicar los textos definitivos se cambia la versión y se pide aceptarlos de nuevo.
 */
export const LEGAL_DOCUMENTS = {
  TERMS: 'borrador-2026-12',
  PRIVACY: 'borrador-2026-12',
} as const;
