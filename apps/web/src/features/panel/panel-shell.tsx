import Link from 'next/link';
import type { ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { cx } from '@/lib/cx';
import { ROLE_LABELS } from './labels';
import type { PanelContext } from './load-panel';

type Section = 'inicio' | 'negocios' | 'publicaciones' | 'equipo' | 'datos';

/** Incorporación asistida: nada se publica hasta que un propietario confirme (CA-07). */
function PendingAcceptance({ organization }: Pick<PanelContext, 'organization'>) {
  if (organization.role === null) {
    return (
      <Alert title="Carga asistida">
        Preparas esta organización hasta que su propietario la acepte. Desde entonces ya no podrás
        entrar.{' '}
        <Link href={`/admin/organizaciones/${organization.id}`} className="font-semibold underline">
          Volver a la administración
        </Link>
      </Alert>
    );
  }
  return (
    <Alert tone="warning" title="Falta confirmar los datos legales">
      Hasta entonces no se puede publicar ni verificar ningún negocio.{' '}
      {organization.permissions.includes('org.manage') ? (
        <Link href={`/panel/${organization.id}/datos`} className="font-semibold underline">
          Confirmar los datos
        </Link>
      ) : (
        'Debe hacerlo un propietario.'
      )}
    </Alert>
  );
}

/** Marco del panel: organización activa, cambio de organización y menú según permisos. */
export function PanelShell({
  panel,
  section,
  title,
  children,
}: {
  panel: PanelContext;
  section: Section;
  title: string;
  children: ReactNode;
}) {
  const { organization, organizations } = panel;
  const base = `/panel/${organization.id}`;
  const links = [
    { id: 'inicio', href: base, label: 'Inicio', visible: true },
    { id: 'negocios', href: `${base}/negocios`, label: 'Negocios', visible: true },
    { id: 'publicaciones', href: `${base}/publicaciones`, label: 'Publicaciones', visible: true },
    { id: 'equipo', href: `${base}/equipo`, label: 'Equipo', visible: organization.role !== null },
    {
      id: 'datos',
      href: `${base}/datos`,
      label: 'Datos legales',
      visible: organization.permissions.includes('org.manage'),
    },
  ].filter((link) => link.visible);
  const others = organizations.filter(
    (item) => item.id !== organization.id && item.status === 'ACTIVE',
  );

  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">Panel de</p>
          <p className="text-xl font-bold break-words">{organization.name}</p>
          <p className="text-sm text-muted">
            Tu rol: {organization.role ? ROLE_LABELS[organization.role] : 'Plataforma'}
          </p>
        </div>
        {/* La clave cierra el menú al pasar a otra organización o sección. */}
        <details key={`${organization.id}-${section}`} className="relative">
          <summary className="flex min-h-11 cursor-pointer items-center rounded-xl border border-line bg-white px-4 text-sm font-semibold hover:bg-brand-50">
            Cambiar de organización
          </summary>
          <ul className="absolute left-0 z-10 mt-1 grid w-72 max-w-[calc(100vw-2rem)] gap-1 rounded-xl border border-line bg-white p-2 text-sm shadow-lg sm:right-0 sm:left-auto">
            {others.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/panel/${item.id}`}
                  className="flex min-h-11 flex-col justify-center rounded-lg px-3 py-2 break-words hover:bg-brand-50"
                >
                  <span className="font-semibold">{item.name}</span>
                  <span className="text-muted">{ROLE_LABELS[item.role]}</span>
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/panel/nueva"
                className="flex min-h-11 items-center rounded-lg px-3 py-2 font-semibold text-brand-700 hover:bg-brand-50"
              >
                Crear otra organización
              </Link>
            </li>
          </ul>
        </details>
      </div>
      <nav aria-label="Panel" className="overflow-x-auto border-b border-line">
        <ul className="flex sm:gap-1">
          {links.map((link) => (
            <li key={link.id}>
              <Link
                href={link.href}
                aria-current={link.id === section ? 'page' : undefined}
                className={cx(
                  'flex min-h-11 items-center border-b-2 px-2.5 text-sm font-semibold whitespace-nowrap sm:px-4',
                  link.id === section
                    ? 'border-brand-700 text-brand-700'
                    : 'border-transparent text-muted hover:text-ink',
                )}
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <h1 className="text-2xl font-bold">{title}</h1>
      {!organization.ownerAccepted && <PendingAcceptance organization={organization} />}
      {children}
    </div>
  );
}
