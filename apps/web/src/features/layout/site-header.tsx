import Link from 'next/link';

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
        <Link href="/" className="flex items-center gap-2 font-bold text-brand-700">
          <span
            aria-hidden
            className="grid size-8 place-items-center rounded-lg bg-brand-700 text-sm text-white"
          >
            MN
          </span>
          <span>
            Marketplace Neiva <span className="sr-only">(nombre provisional)</span>
          </span>
        </Link>
        <nav aria-label="Principal" className="flex items-center gap-1 text-sm font-semibold">
          <Link href="/cuenta" className="rounded-lg px-3 py-2 hover:bg-brand-50">
            Mi cuenta
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto flex max-w-5xl flex-wrap gap-x-6 gap-y-2 px-4 py-6 text-sm text-muted">
        <p>Versión de prueba. Nombre e identidad provisionales.</p>
        <Link href="/legal/terminos" className="underline">
          Términos
        </Link>
        <Link href="/legal/privacidad" className="underline">
          Tratamiento de datos
        </Link>
        <Link href="/legal/fuentes" className="underline">
          Fuentes de los datos
        </Link>
      </div>
    </footer>
  );
}
