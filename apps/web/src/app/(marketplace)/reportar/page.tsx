import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { loadBusiness, loadListing } from '@/features/marketplace/load-public';
import { ReportForm } from '@/features/marketplace/report-form';
import { loginToReport, reportPath } from '@/features/marketplace/report-target';
import { getSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Reportar' };

async function loadTarget({
  publicacion,
  negocio,
}: Awaited<PageProps<'/reportar'>['searchParams']>) {
  if (typeof publicacion === 'string') {
    const listing = await loadListing(publicacion);
    return (
      listing && {
        type: 'LISTING' as const,
        slug: listing.slug,
        name: listing.title,
        path: `/p/${listing.slug}`,
      }
    );
  }
  const business = typeof negocio === 'string' ? await loadBusiness(negocio) : null;
  return (
    business && {
      type: 'BUSINESS' as const,
      slug: business.slug,
      name: business.name,
      path: `/negocio/${business.slug}`,
    }
  );
}

/** Reportar exige cuenta; ver el contenido, no. */
export default async function ReportPage({ searchParams }: PageProps<'/reportar'>) {
  const target = await loadTarget(await searchParams);
  if (!target) notFound();
  const { type, slug, name, path } = target;
  const session = await getSession();
  if (session.status === 'unavailable') return <ServiceUnavailable />;
  return (
    <div className="mx-auto grid max-w-xl gap-6 px-4 py-8">
      <div className="grid gap-2">
        <h1 className="text-2xl font-bold">
          {type === 'LISTING' ? 'Reportar una publicación' : 'Reportar un negocio'}
        </h1>
        <Link href={path} className="justify-self-start break-words text-brand-700 underline">
          {name}
        </Link>
      </div>
      {session.status === 'signed-in' ? (
        <ReportForm type={type} slug={slug} />
      ) : (
        <>
          <Alert title="Para reportar necesitas una cuenta">
            Así evitamos reportes falsos. El negocio no sabrá quién lo envió.
          </Alert>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={loginToReport(reportPath(type, slug))}>Iniciar sesión</ButtonLink>
            <ButtonLink href="/registro" variant="secondary">
              Crear cuenta
            </ButtonLink>
          </div>
        </>
      )}
    </div>
  );
}
