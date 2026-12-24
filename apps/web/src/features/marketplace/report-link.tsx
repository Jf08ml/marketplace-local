import Link from 'next/link';
import { reportPath } from './report-target';

/** Discreto, al final de la página. Los buscadores no lo siguen. */
export function ReportLink({ type, slug }: { type: 'LISTING' | 'BUSINESS'; slug: string }) {
  return (
    <p className="border-t border-line pt-3">
      <Link
        href={reportPath(type, slug)}
        rel="nofollow"
        prefetch={false}
        className="inline-flex min-h-11 items-center text-sm text-muted underline"
      >
        {type === 'LISTING' ? 'Reportar esta publicación' : 'Reportar este negocio'}
      </Link>
    </p>
  );
}
