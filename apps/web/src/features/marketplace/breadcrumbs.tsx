import Link from 'next/link';

/** Camino hasta la página actual, que no se enlaza a sí misma. */
export function Breadcrumbs({ items }: { items: { name: string; href: string }[] }) {
  return (
    <nav aria-label="Ruta" className="text-sm">
      <ol className="flex flex-wrap gap-x-2">
        {[{ name: 'Inicio', href: '/' }, ...items].map(({ name, href }, index) => (
          <li key={href} className="flex gap-2">
            {index > 0 && (
              <span aria-hidden className="text-muted">
                ›
              </span>
            )}
            <Link href={href} className="py-1 text-brand-700 underline">
              {name}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
