import { describe, expect, it } from 'vitest';
import { loginToReport, readReturn, reportPath } from './report-target';

describe('volver al reporte después de ingresar', () => {
  it('conserva la dirección del reporte', () => {
    const path = reportPath('LISTING', 'aspa-de-prueba-1');
    const url = new URL(loginToReport(path), 'https://ejemplo.test');
    expect(readReturn(url.searchParams.get('volver')!)).toBe(path);
  });

  it.each([
    'https://otro.test',
    '//otro.test',
    '/\\otro.test',
    '/reportar?negocio=//otro.test',
    '/reportar?negocio=a&volver=https://otro.test',
    '/reportar?negocio=a\n',
    'javascript:alert(1)',
    '/panel',
    ['/reportar?negocio=a', '/reportar?negocio=b'],
    undefined,
  ])('ignora %j', (value) => {
    expect(readReturn(value)).toBeNull();
  });
});
