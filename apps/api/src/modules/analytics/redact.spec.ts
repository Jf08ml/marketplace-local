import { describe, expect, it } from 'vitest';
import { redact } from './redact.js';

describe('texto buscado', () => {
  it.each([
    ['plomero 300 123 4567', 'plomero'],
    ['plomero (608) 871-2345 urgente', 'plomero urgente'],
    ['llamar a +57 3001234567', 'llamar a'],
    ['blst4655 3001234567', 'blst4655'],
    ['3001234567', null],
    ['cédula 1.075.123.456', 'cédula'],
    ['ana.perez@example.test aspa', 'aspa'],
  ])('«%s» pierde los datos personales', (value, text) => {
    expect(redact(value)).toEqual({ text, removed: true });
  });

  it.each([
    'tubo pvc 1/2',
    'aspa samurai 18 pulgadas',
    'blst4655',
    'LM35123456',
    'rodamiento 6204-2rs',
  ])('«%s» no cambia', (value) => {
    expect(redact(value)).toEqual({ text: value, removed: false });
  });
});
