import type { Metadata } from 'next';
import type { AdminOrganization } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { AdminShell } from '@/features/admin/admin-shell';
import { LegalInfoReader } from '@/features/admin/legal-info-reader';
import { loadAdmin } from '@/features/admin/load-admin';
import { InviteOwner, ListingLimit } from '@/features/admin/organization-forms';
import { STATUS_LABELS } from '@/features/businesses/labels';
import { TYPE_LABELS } from '@/features/panel/labels';

export const metadata: Metadata = { title: 'Organización' };

export default async function OrganizationPage({
  params,
}: PageProps<'/admin/organizaciones/[id]'>) {
  const { id } = await params;
  const organization = await loadAdmin<AdminOrganization>(
    `organizations/${encodeURIComponent(id)}`,
  );
  if (!organization) return <ServiceUnavailable />;
  const { ownerAccepted, hasOwner, status, businesses } = organization;
  const assisting = !ownerAccepted && status === 'ACTIVE';
  return (
    <AdminShell section="organizaciones" title={organization.name}>
      <p className="text-sm text-muted">{TYPE_LABELS[organization.type]}</p>
      {assisting && (
        <Alert title={hasOwner ? 'El propietario ya entró' : 'Todavía no tiene propietario'}>
          <p>
            {hasOwner
              ? 'Falta que confirme los datos legales y acepte.'
              : 'Carga sus negocios y publicaciones, y luego invita al propietario.'}{' '}
            Puedes cargar datos hasta que acepte.
          </p>
          <ButtonLink href={`/panel/${id}`} variant="secondary" className="mt-3">
            Cargar datos en su panel
          </ButtonLink>
        </Alert>
      )}
      <Card className="grid gap-3">
        <h2 className="font-semibold">Negocios</h2>
        {businesses.length === 0 && <p className="text-muted">Todavía no tiene.</p>}
        <ul className="grid gap-2">
          {businesses.map((business) => (
            <li key={business.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 break-words">{business.name}</span>
              <Badge tone={business.status === 'ACTIVE' ? 'brand' : 'neutral'}>
                {STATUS_LABELS[business.status]}
              </Badge>
            </li>
          ))}
        </ul>
      </Card>
      {assisting && !hasOwner && (
        <InviteOwner orgId={id} invitation={organization.ownerInvitation} />
      )}
      <ListingLimit orgId={id} current={organization.listingLimit} />
      {ownerAccepted && <LegalInfoReader orgId={id} />}
    </AdminShell>
  );
}
