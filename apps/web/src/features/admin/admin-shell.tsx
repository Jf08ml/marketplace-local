import Link from 'next/link';
import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';

const LINKS = [
  { id: 'verificaciones', label: 'Verificaciones' },
  { id: 'reportes', label: 'Reportes' },
  { id: 'publicaciones', label: 'Publicaciones' },
  { id: 'organizaciones', label: 'Organizaciones' },
  { id: 'busquedas', label: 'Búsquedas' },
  { id: 'sinonimos', label: 'Sinónimos' },
] as const;

/** Marco de la administración de la plataforma. */
export function AdminShell({
  section,
  title,
  children,
}: {
  section: (typeof LINKS)[number]['id'];
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6">
      <p className="text-xl font-bold">Administración</p>
      <nav aria-label="Administración" className="overflow-x-auto border-b border-line">
        <ul className="flex sm:gap-1">
          {LINKS.map(({ id, label }) => (
            <li key={id}>
              <Link
                href={`/admin/${id}`}
                aria-current={id === section ? 'page' : undefined}
                className={cx(
                  'flex min-h-11 items-center border-b-2 px-2.5 text-sm font-semibold whitespace-nowrap sm:px-4',
                  id === section
                    ? 'border-brand-700 text-brand-700'
                    : 'border-transparent text-muted hover:text-ink',
                )}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <h1 className="text-2xl font-bold break-words">{title}</h1>
      {children}
    </div>
  );
}
