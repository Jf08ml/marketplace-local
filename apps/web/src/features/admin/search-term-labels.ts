import type { SearchTermClass } from '@marketplace/contracts';

/** Por qué no hubo resultados, y qué hacer con cada caso. */
export const TERM_CLASSES: Record<SearchTermClass, { label: string; help: string }> = {
  NO_SUPPLY: { label: 'Falta oferta', help: 'Buscar negocios que lo vendan o lo hagan.' },
  MISSING_SYNONYM: {
    label: 'Falta un sinónimo',
    help: 'Existe con otro nombre: agrega el sinónimo.',
  },
  TYPO: { label: 'Mal escrito', help: 'Un error que la búsqueda no reconoció.' },
  OUT_OF_SCOPE: { label: 'Fuera del marketplace', help: 'No es algo que se ofrezca aquí.' },
  SPAM: { label: 'Sin sentido', help: 'Pruebas, bromas o robots.' },
};
export const CLASS_OPTIONS = Object.entries(TERM_CLASSES) as [
  SearchTermClass,
  (typeof TERM_CLASSES)[SearchTermClass],
][];
