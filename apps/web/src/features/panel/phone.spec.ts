import { describe, expect, it } from 'vitest';
import { toInternationalPhone } from './phone';

describe('toInternationalPhone', () => {
  it.each([
    ['300 123 4567', '+573001234567'],
    ['(608) 871-0000', '+576088710000'],
    ['57 300 123 4567', '+573001234567'],
    ['+57 300 123 4567', '+573001234567'],
    ['+1 305 555 0100', '+13055550100'],
  ])('%s queda %s', (typed, expected) => expect(toInternationalPhone(typed)).toBe(expected));

  it('no completa un número incompleto', () => {
    expect(toInternationalPhone('871 0000')).toBe('8710000');
  });
});
