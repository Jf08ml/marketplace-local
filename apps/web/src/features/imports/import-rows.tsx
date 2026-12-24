import Link from 'next/link';
import type { ImportRow } from '@marketplace/contracts';
import { Badge, Card } from '@/components/ui/card';
import { describeRow, SKIP_MESSAGES } from './labels';

/** Filas del archivo con lo que pasaría, o pasó, con cada una. */
export function ImportRows({
  orgId,
  rows,
  stopped,
}: {
  orgId: string;
  rows: ImportRow[];
  stopped: boolean;
}) {
  return (
    <ul className="grid gap-3">
      {rows.map((row) => {
        const { label, tone } = describeRow(row, stopped);
        const { nombre, codigo, precio, tipo_precio, categoria } = row.values;
        const details = [
          codigo && `Código ${codigo}`,
          categoria,
          [tipo_precio, precio].filter(Boolean).join(' '),
        ].filter(Boolean);
        return (
          <li key={row.rowNumber}>
            <Card className="grid gap-2 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-muted">Fila {row.rowNumber}</span>
                <Badge tone={tone}>{label}</Badge>
              </div>
              <p className="font-semibold break-words">{nombre ?? codigo ?? 'Sin nombre'}</p>
              {details.length > 0 && (
                <p className="text-sm break-words text-muted">{details.join(' · ')}</p>
              )}
              {row.skipReason && <p className="text-sm">{SKIP_MESSAGES[row.skipReason]}</p>}
              {row.listingId && (
                <Link
                  href={`/panel/${orgId}/publicaciones/${row.listingId}`}
                  className="py-1 text-sm text-brand-700 underline"
                >
                  Ver la publicación
                </Link>
              )}
              {row.errors.length > 0 && (
                <ul className="grid gap-1 text-sm">
                  {row.errors.map(({ column, message, receivedValue }, index) => (
                    <li key={index} className="break-words">
                      {column && <strong>{column}: </strong>}
                      {message}
                      {receivedValue && (
                        <span className="text-muted"> Venía «{receivedValue}».</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
