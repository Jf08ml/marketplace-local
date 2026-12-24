import type { LISTING_STATUSES } from '@marketplace/contracts';

/** Publicaciones ficticias sobre las que se prueban las consultas. */
export interface Item {
  slug: string;
  title: string;
  category: string;
  brand?: string;
  model?: string;
  description?: string;
  /** Tipo de servicio: sin él es un producto. */
  service?: string;
  price?: number | null;
  availability?: string;
  status?: (typeof LISTING_STATUSES)[number];
  business?: string;
}

export const CATALOG: Item[] = [
  {
    slug: 'aspa-samurai',
    title: 'Aspa para ventilador Samurai 18"',
    category: 'repuestos-para-electrodomesticos',
    brand: 'Samurai',
    price: 18_000,
  },
  {
    slug: 'motor-ventilador',
    title: 'Motor para ventilador de pedestal',
    category: 'repuestos-para-electrodomesticos',
    description: 'Compatible según el comercio con varias aspas.',
    price: 65_000,
    availability: 'ON_REQUEST',
  },
  {
    slug: 'cuchilla-licuadora',
    title: 'Cuchilla de licuadora Oster',
    category: 'repuestos-para-electrodomesticos',
    brand: 'Oster',
    model: 'BLST-4655',
    price: 22_000,
  },
  {
    slug: 'tubo-media',
    title: 'Tubo PVC presión 1/2 x 6 metros',
    category: 'materiales-de-plomeria',
    price: 19_500,
  },
  {
    slug: 'tubo-tres-cuartos',
    title: 'Tubo PVC presión 3/4 x 6 metros',
    category: 'materiales-de-plomeria',
    price: 28_000,
  },
  {
    slug: 'llave-lavaplatos',
    title: 'Llave para lavaplatos cuello alto',
    category: 'materiales-de-plomeria',
    availability: 'OUT_OF_STOCK',
    price: 74_900,
  },
  {
    slug: 'vinilo-blanco',
    title: 'Pintura vinilo blanco tipo 1',
    category: 'pintura',
    price: 89_000,
  },
  { slug: 'esmalte', title: 'Esmalte sintético azul', category: 'pintura' },
  {
    slug: 'destape',
    title: 'Destape de cañerías a domicilio',
    category: 'plomeria',
    service: 'destape-de-canerias',
  },
];

/**
 * Consultas que la búsqueda debe resolver. **Para añadir una real:** copia las palabras exactas de
 * la entrevista, sin nombre ni datos de la persona, con `source: 'INTERVIEW'`. Si ninguna
 * publicación de `CATALOG` sirve, agrega una parecida a la que buscaba.
 *
 * Las de `EXAMPLE` son inventadas: detectan retrocesos, pero no bastan para ajustar los pesos
 * (documento 03, §10). La meta son unas 50 reales.
 */
export const QUERIES: {
  query: string;
  listing: string;
  /** `FIRST`: la primera. `PAGE`: basta la primera página, porque hay varias respuestas buenas. */
  position: 'FIRST' | 'PAGE';
  source: 'EXAMPLE' | 'INTERVIEW';
}[] = [
  {
    query: 'cuchiya ventilador samurai',
    listing: 'aspa-samurai',
    position: 'PAGE',
    source: 'EXAMPLE',
  },
  { query: 'ASPA VENTILADOR', listing: 'aspa-samurai', position: 'FIRST', source: 'EXAMPLE' },
  {
    query: 'aspas para ventiladores',
    listing: 'aspa-samurai',
    position: 'FIRST',
    source: 'EXAMPLE',
  },
  {
    query: 'aspa ventilador 18 pulgadas',
    listing: 'aspa-samurai',
    position: 'FIRST',
    source: 'EXAMPLE',
  },
  { query: 'bentilador samurai', listing: 'aspa-samurai', position: 'FIRST', source: 'EXAMPLE' },
  { query: 'ventiladr', listing: 'aspa-samurai', position: 'FIRST', source: 'EXAMPLE' },
  {
    query: 'cuchilla licuadora',
    listing: 'cuchilla-licuadora',
    position: 'FIRST',
    source: 'EXAMPLE',
  },
  {
    query: 'cuchiya licuadora',
    listing: 'cuchilla-licuadora',
    position: 'FIRST',
    source: 'EXAMPLE',
  },
  { query: 'blst4655', listing: 'cuchilla-licuadora', position: 'FIRST', source: 'EXAMPLE' },
  { query: 'BLST 4655', listing: 'cuchilla-licuadora', position: 'FIRST', source: 'EXAMPLE' },
  { query: 'blst-4655', listing: 'cuchilla-licuadora', position: 'FIRST', source: 'EXAMPLE' },
  { query: 'tubo 1/2', listing: 'tubo-media', position: 'FIRST', source: 'EXAMPLE' },
  { query: 'tubo pvc 3/4', listing: 'tubo-tres-cuartos', position: 'FIRST', source: 'EXAMPLE' },
  { query: 'yave labaplatos', listing: 'llave-lavaplatos', position: 'FIRST', source: 'EXAMPLE' },
  { query: 'pintura blanca', listing: 'vinilo-blanco', position: 'FIRST', source: 'EXAMPLE' },
  { query: 'binilo', listing: 'vinilo-blanco', position: 'FIRST', source: 'EXAMPLE' },
  { query: 'esmalte azul', listing: 'esmalte', position: 'FIRST', source: 'EXAMPLE' },
  { query: 'cañerias tapadas destape', listing: 'destape', position: 'FIRST', source: 'EXAMPLE' },
  { query: 'destape de caneria', listing: 'destape', position: 'FIRST', source: 'EXAMPLE' },
  { query: 'destapar cañería', listing: 'destape', position: 'FIRST', source: 'EXAMPLE' },
  // También son «Materiales de plomería»: no hay un primero indiscutible.
  { query: 'plomero', listing: 'destape', position: 'PAGE', source: 'EXAMPLE' },
  { query: 'plomería', listing: 'destape', position: 'PAGE', source: 'EXAMPLE' },
];
