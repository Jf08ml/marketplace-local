import { createOrganizationSchema, normalizeDocumentNumber } from '@marketplace/contracts';
import { describe, expect, it } from 'vitest';

const input = (documentType: string, documentNumber: string) => ({
  name: 'Ferretería Prueba',
  type: 'COMPANY',
  legalInfo: {
    legalName: 'Prueba S.A.S.',
    documentType,
    documentNumber,
    notificationAddress: 'Dirección de prueba 1',
    notificationCityId: '01900000-0000-7000-8000-000000000000',
    phone: '+573000000000',
  },
});

describe('número de documento', () => {
  it.each([
    ['NIT', '900.123.456-7', '900123456'],
    ['NIT', '900123456', '900123456'],
    ['CC', '1.075.000.000', '1075000000'],
    ['PASSPORT', ' ab 12345 ', 'AB12345'],
  ])('%s «%s» se guarda como %s', (type, value, expected) => {
    expect(normalizeDocumentNumber(type, value)).toBe(expected);
    expect(createOrganizationSchema.parse(input(type, value)).legalInfo.documentNumber).toBe(
      expected,
    );
  });

  it('rechaza letras en NIT y cédula, y señala el campo', () => {
    for (const type of ['NIT', 'CC']) {
      const result = createOrganizationSchema.safeParse(input(type, 'ABC123456'));
      expect(result.error?.issues[0]?.path).toEqual(['legalInfo', 'documentNumber']);
    }
  });
});
