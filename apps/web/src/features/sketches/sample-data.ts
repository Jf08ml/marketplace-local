/**
 * Datos ficticios para los bocetos de entrevistas. Ningún negocio, precio ni disponibilidad
 * es real; los barrios sí son de Neiva, solo para dar contexto.
 */
export interface SampleBusiness {
  id: string;
  name: string;
  neighborhood: string;
  distanceKm: number;
  verified: boolean;
  approximate?: boolean;
  hours: string;
}

export interface SampleListing {
  id: string;
  kind: 'PRODUCT' | 'SERVICE';
  title: string;
  category: string;
  price: string;
  availability?: 'AVAILABLE' | 'ON_REQUEST';
  description: string;
  businessId: string;
}

export const businesses: SampleBusiness[] = [
  {
    id: 'b1',
    name: 'Ferretería El Ejemplo',
    neighborhood: 'Centro',
    distanceKm: 1.2,
    verified: true,
    hours: 'Lun a sáb, 7:30 a. m. – 6:00 p. m.',
  },
  {
    id: 'b2',
    name: 'Depósito Muestra',
    neighborhood: 'Quirinal',
    distanceKm: 2.8,
    verified: false,
    hours: 'Lun a vie, 8:00 a. m. – 5:00 p. m.',
  },
  {
    id: 'b3',
    name: 'Técnico de Prueba',
    neighborhood: 'Cándido Leguízamo',
    distanceKm: 3.5,
    verified: true,
    approximate: true,
    hours: 'Atiende a domicilio',
  },
];

export const listings: SampleListing[] = [
  {
    id: 'p1',
    kind: 'PRODUCT',
    title: 'Tubo PVC presión 1/2" × 6 m',
    category: 'Plomería',
    price: '$ 18.500',
    availability: 'AVAILABLE',
    description: 'Tubo para agua potable. Referencia de ejemplo.',
    businessId: 'b1',
  },
  {
    id: 'p2',
    kind: 'PRODUCT',
    title: 'Tubo PVC sanitario 2" × 3 m',
    category: 'Plomería',
    price: '$ 27.000',
    availability: 'ON_REQUEST',
    description: 'Para desagües. Referencia de ejemplo.',
    businessId: 'b2',
  },
  {
    id: 'p3',
    kind: 'PRODUCT',
    title: 'Pintura vinilo blanca, galón',
    category: 'Pintura',
    price: 'Precio a consultar',
    availability: 'AVAILABLE',
    description: 'Uso interior. Referencia de ejemplo.',
    businessId: 'b1',
  },
  {
    id: 's1',
    kind: 'SERVICE',
    title: 'Reparación de fugas y tuberías',
    category: 'Plomería',
    price: 'Desde $ 60.000',
    description: 'Visita, diagnóstico y reparación. El precio final se acuerda con la cotización.',
    businessId: 'b3',
  },
];

export const businessOf = (listing: SampleListing) =>
  businesses.find((b) => b.id === listing.businessId)!;
export const availabilityLabel = { AVAILABLE: 'Disponible', ON_REQUEST: 'Bajo pedido' } as const;
