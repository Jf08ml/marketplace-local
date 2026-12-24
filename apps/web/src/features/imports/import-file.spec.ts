import { IMPORT_TYPES, MAX_IMPORT_BYTES as API_MAX } from '@marketplace/contracts';
import { describe, expect, it } from 'vitest';
import { importFileProblem, importType, MAX_IMPORT_BYTES } from './import-file';

describe('archivo por importar', () => {
  it('usa los mismos tipos y límites que la API', () => {
    expect(['a.csv', 'Lista.v2.XLSX'].map(importType)).toEqual([...IMPORT_TYPES]);
    expect(MAX_IMPORT_BYTES).toBe(API_MAX);
  });

  it.each([
    ['lista.xlsx', 10, null],
    ['lista.xls', 10, /guárdalo como .xlsx/],
    ['lista.pdf', 10, /\.xlsx o \.csv/],
    ['csv', 0, /vacío/],
    ['lista.csv', MAX_IMPORT_BYTES + 1, /5 MB/],
  ])('%s de %i bytes', (name, size, message) => {
    const problem = importFileProblem({ name, size });
    if (message) expect(problem).toMatch(message);
    else expect(problem).toBeNull();
  });
});
