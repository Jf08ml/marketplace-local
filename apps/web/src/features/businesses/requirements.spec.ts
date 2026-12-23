import type { Branch, Business } from '@marketplace/contracts';
import { describe, expect, it } from 'vitest';
import { missingRequirements } from './requirements';

const branch = (visibility: 'PUBLIC' | 'HIDDEN', status: Branch['status'] = 'ACTIVE') =>
  ({ status, location: { visibility } }) as Branch;
const business = (branches: Branch[], whatsappPhone: string | null = '+573000000000') =>
  ({ branches, whatsappPhone }) as Business;

describe('requisitos para verificar', () => {
  it('completo con WhatsApp y una sucursal pública activa', () => {
    expect(missingRequirements(business([branch('PUBLIC')]))).toEqual([]);
  });

  it('una sucursal oculta o inactiva no basta', () => {
    expect(missingRequirements(business([branch('HIDDEN')]))).toHaveLength(1);
    expect(missingRequirements(business([branch('PUBLIC', 'INACTIVE')]))).toHaveLength(1);
    expect(missingRequirements(business([], null))).toHaveLength(2);
  });
});
