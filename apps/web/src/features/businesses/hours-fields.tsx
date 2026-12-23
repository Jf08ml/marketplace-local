'use client';
import { Button } from '@/components/ui/button';
import type { Range, Week } from './hours';
import { DAYS } from './labels';

const MAX_RANGES = 3;
const DEFAULT_RANGE: Range = { open: '08:00', close: '18:00' };
const time =
  'min-h-11 min-w-30 flex-1 rounded-xl border border-line bg-white px-2 text-base sm:flex-none sm:px-3';

export function HoursFields({
  week,
  onChange,
  rejected,
}: {
  week: Week;
  onChange: (week: Week) => void;
  rejected: (field: string) => boolean;
}) {
  const set = (day: keyof Week, ranges: Range[]) => onChange({ ...week, [day]: ranges });
  const copyMonday = () =>
    onChange({ ...week, tue: week.mon, wed: week.mon, thu: week.mon, fri: week.mon });

  return (
    <fieldset className="grid gap-3">
      <legend className="font-semibold">Horario</legend>
      <p className="mt-1 text-sm text-muted">
        Marca los días en que atiendes. Si no marcas ninguno, saldrá como «sin informar». Para
        cerrar a medianoche escribe 00:00.
      </p>
      <ul className="divide-y divide-line rounded-card border border-line bg-white">
        {DAYS.map(({ id, label }) => {
          const ranges = week[id];
          const error = rejected(`openingHours.${id}`);
          return (
            <li key={id} className="grid gap-3 p-4 sm:grid-cols-[9rem_1fr]">
              <label className="flex min-h-11 items-center gap-3 self-start font-semibold">
                <input
                  type="checkbox"
                  className="size-5 accent-brand-700"
                  checked={ranges.length > 0}
                  onChange={(event) => set(id, event.target.checked ? [DEFAULT_RANGE] : [])}
                />
                {label}
              </label>
              {ranges.length > 0 ? (
                <div className="grid gap-2">
                  {ranges.map((range, index) => {
                    const edit = (change: Partial<Range>) =>
                      set(
                        id,
                        ranges.map((item, at) => (at === index ? { ...item, ...change } : item)),
                      );
                    const name = ranges.length > 1 ? `${label}, franja ${index + 1}` : label;
                    return (
                      <div key={index} className="flex flex-wrap items-center gap-2">
                        <input
                          type="time"
                          className={time}
                          aria-label={`${name}: abre`}
                          aria-invalid={error || undefined}
                          value={range.open}
                          onChange={(event) => edit({ open: event.target.value })}
                        />
                        <span aria-hidden>a</span>
                        <input
                          type="time"
                          className={time}
                          aria-label={`${name}: cierra`}
                          aria-invalid={error || undefined}
                          value={range.close}
                          onChange={(event) => edit({ close: event.target.value })}
                        />
                        {index > 0 && (
                          <Button
                            variant="ghost"
                            aria-label={`Quitar ${name}`}
                            onClick={() =>
                              set(
                                id,
                                ranges.filter((_, at) => at !== index),
                              )
                            }
                          >
                            Quitar
                          </Button>
                        )}
                      </div>
                    );
                  })}
                  {error && (
                    <p className="text-sm font-medium text-danger-700">
                      Revisa las horas: cada franja debe cerrar después de abrir y no cruzarse con
                      otra.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {ranges.length < MAX_RANGES && (
                      <Button
                        variant="ghost"
                        aria-label={`Agregar otra franja el ${label.toLowerCase()}`}
                        onClick={() => set(id, [...ranges, { open: '', close: '' }])}
                      >
                        Agregar otra franja
                      </Button>
                    )}
                    {id === 'mon' && (
                      <Button variant="ghost" onClick={copyMonday}>
                        Copiar a martes–viernes
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="flex min-h-11 items-center text-sm text-muted">Cerrado</p>
              )}
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
