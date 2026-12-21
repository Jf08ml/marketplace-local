import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';

type Tone = 'info' | 'success' | 'warning' | 'error';

const tones: Record<Tone, string> = {
  info: 'border-info-800/20 bg-info-50 text-info-800',
  success: 'border-success-800/20 bg-success-50 text-success-800',
  warning: 'border-warning-800/20 bg-warning-50 text-warning-800',
  error: 'border-danger-700/20 bg-danger-50 text-danger-700',
};

/** Los errores se anuncian de inmediato; el resto, sin interrumpir. */
export function Alert({
  tone = 'info',
  title,
  children,
}: {
  tone?: Tone;
  title?: string;
  children?: ReactNode;
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx('rounded-xl border p-4 text-sm', tones[tone])}
    >
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={cx(title && 'mt-1')}>{children}</div>}
    </div>
  );
}
