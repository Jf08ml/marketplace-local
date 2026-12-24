import type { ModerationHistory } from '@marketplace/contracts';
import { Card } from '@/components/ui/card';
import { ACTION_LABELS, formatInstant, TARGET_LABELS } from './labels';

/** Quién decidió qué y por qué, de lo más nuevo a lo más antiguo (RF-VER-05). */
export function ModerationLog({ items }: ModerationHistory) {
  return (
    <Card className="grid gap-3">
      <h2 className="font-semibold">Historial de decisiones</h2>
      {items.length === 0 && <p className="text-muted">Todavía no hay.</p>}
      <ul className="grid gap-3">
        {items.map(({ id, action, target, reason, createdAt, own }) => (
          <li key={id} className="grid gap-0.5 text-sm">
            <p className="break-words">
              <strong>{ACTION_LABELS[action]}</strong> · {TARGET_LABELS[target.type]} «{target.name}
              »
            </p>
            {reason && <p className="break-words whitespace-pre-line">{reason}</p>}
            <p className="text-muted">
              {formatInstant(createdAt)} · {own ? 'Tú' : 'Otra persona del equipo'}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
