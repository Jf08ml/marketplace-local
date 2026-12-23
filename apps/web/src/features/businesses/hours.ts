import type { OpeningHours } from '@marketplace/contracts';
import { DAYS } from './labels';

export interface Range {
  open: string;
  close: string;
}
export type Week = Record<keyof OpeningHours, Range[]>;

/** El control de hora no admite 24:00: en pantalla, cerrar a medianoche es 00:00. */
export function toWeek(hours: OpeningHours | null): Week {
  return Object.fromEntries(
    DAYS.map(({ id }) => [
      id,
      (hours?.[id] ?? []).map(({ open, close }) => ({
        open,
        close: close === '24:00' ? '00:00' : close,
      })),
    ]),
  ) as Week;
}

/** Sin ningún día abierto el horario queda «sin informar». Las franjas salen en orden. */
export function toOpeningHours(week: Week): OpeningHours | null {
  const open = DAYS.filter(({ id }) => week[id].length > 0);
  if (!open.length) return null;
  return Object.fromEntries(
    open.map(({ id }) => [
      id,
      week[id]
        .map((range) => ({ ...range, close: range.close === '00:00' ? '24:00' : range.close }))
        .sort((a, b) => a.open.localeCompare(b.open)),
    ]),
  );
}

/** «8:00–12:00 y 14:00–18:00», para mostrar un día. */
export function describeDay(ranges: Range[] | undefined): string {
  if (!ranges?.length) return 'Cerrado';
  const hour = (value: string) => value.replace(/^0(?=\d:)/, '');
  return ranges.map(({ open, close }) => `${hour(open)}–${hour(close)}`).join(' y ');
}
