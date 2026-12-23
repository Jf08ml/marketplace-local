import type { Branch, Business } from '@marketplace/contracts';
import { describe, expect, it } from 'vitest';
import { missingRequirements } from './requirements';

const branch = (visibility: 'PUBLIC' | 'HIDDEN', status: Branch['status'] = 'ACTIVE') =>
  ({ status, location: { visibility } }) as Branch;
const business = (
  branches: Branch[],
  whatsappPhone: string | null = '+573000000000',
  coverage: Business['coverage'] = null,
) => ({ branches, whatsappPhone, coverage }) as Business;

describe('requisitos para verificar', () => {
  it('completo con WhatsApp y una sucursal pública activa', () => {
    expect(missingRequirements(business([branch('PUBLIC')]))).toEqual([]);
  });

  it('una zona de cobertura reemplaza a la sucursal', () => {
    const coverage = { type: 'CITY' as const, cityId: 'c' };
    expect(missingRequirements(business([], '+573000000000', coverage))).toEqual([]);
  });

  it('una sucursal oculta o inactiva no basta', () => {
    expect(missingRequirements(business([branch('HIDDEN')]))).toHaveLength(1);
    expect(missingRequirements(business([branch('PUBLIC', 'INACTIVE')]))).toHaveLength(1);
    expect(missingRequirements(business([], null))).toHaveLength(2);
  });
});
