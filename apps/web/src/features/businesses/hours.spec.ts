import { describe, expect, it } from 'vitest';
import { describeDay, toOpeningHours, toWeek } from './hours';

describe('horario', () => {
  it('sin días abiertos queda sin informar', () => {
    expect(toOpeningHours(toWeek(null))).toBeNull();
  });

  it('va y vuelve sin cambios, también al cerrar a medianoche', () => {
    const hours = {
      fri: [{ open: '18:00', close: '24:00' }],
      sat: [{ open: '00:00', close: '02:00' }],
    };
    expect(toWeek(hours).fri).toEqual([{ open: '18:00', close: '00:00' }]);
    expect(toOpeningHours(toWeek(hours))).toEqual(hours);
  });

  it('ordena las franjas', () => {
    const week = toWeek(null);
    week.mon = [
      { open: '14:00', close: '18:00' },
      { open: '08:00', close: '12:00' },
    ];
    expect(describeDay(toOpeningHours(week)?.mon)).toBe('8:00–12:00 y 14:00–18:00');
    expect(describeDay(undefined)).toBe('Cerrado');
  });
});
