import type { Metadata } from 'next';
import type { Verification } from '@marketplace/contracts';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { AdminShell } from '@/features/admin/admin-shell';
import { VERIFICATION_LABELS } from '@/features/admin/labels';
import { LegalInfoReader } from '@/features/admin/legal-info-reader';
import { loadAdmin } from '@/features/admin/load-admin';
import { VerificationReview } from '@/features/admin/verification-review';
import { BusinessDetails } from '@/features/businesses/business-details';
import { loadCategories, loadPlaces, loadServiceTypes } from '@/features/businesses/load-business';
import { missingRequirements } from '@/features/businesses/requirements';

export const metadata: Metadata = { title: 'Verificar negocio' };

export default async function VerificationPage({
  params,
}: PageProps<'/admin/verificaciones/[id]'>) {
  const { id } = await params;
  const verification = await loadAdmin<Verification>(`verifications/${encodeURIComponent(id)}`);
  const [categories, places, serviceTypes] = await Promise.all([
    loadCategories(),
    loadPlaces(),
    loadServiceTypes(),
  ]);
  if (!verification || !categories || !places || !serviceTypes) return <ServiceUnavailable />;
  const { status, message, business, organization } = verification;
  const missing = missingRequirements(business, true);
  return (
    <AdminShell section="verificaciones" title={business.name}>
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone="brand">{VERIFICATION_LABELS[status]}</Badge>
        <p className="text-sm text-muted">
          Organización:{' '}
          <Link
            href={`/admin/organizaciones/${organization.id}`}
            className="break-words text-brand-700 underline"
          >
            {organization.name}
          </Link>
        </p>
      </div>
      {message && (
        <Alert title="Último mensaje enviado al negocio">
          <p className="break-words whitespace-pre-line">{message}</p>
        </Alert>
      )}
      {status === 'IN_REVIEW' && missing.length > 0 && (
        <Alert tone="warning" title="Ya no cumple los requisitos">
          Falta: {missing.join(' ')}
        </Alert>
      )}
      <VerificationReview id={id} status={status} businessStatus={business.status} />
      <LegalInfoReader orgId={organization.id} />
      <BusinessDetails
        orgId={organization.id}
        business={business}
        canManage={false}
        categories={categories}
        places={places}
        serviceTypes={serviceTypes}
      />
    </AdminShell>
  );
}
