import type { Metadata } from 'next';
import type { AdminOrganization, ModerationHistory } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { AdminShell } from '@/features/admin/admin-shell';
import { LegalInfoReader } from '@/features/admin/legal-info-reader';
import { loadAdmin } from '@/features/admin/load-admin';
import { Moderation } from '@/features/admin/moderation';
import { ModerationLog } from '@/features/admin/moderation-log';
import { InviteOwner, ListingLimit } from '@/features/admin/organization-forms';
import { STATUS_LABELS } from '@/features/businesses/labels';
import { TYPE_LABELS } from '@/features/panel/labels';

export const metadata: Metadata = { title: 'Organización' };

export default async function OrganizationPage({
  params,
}: PageProps<'/admin/organizaciones/[id]'>) {
  const { id } = await params;
  const path = `organizations/${encodeURIComponent(id)}`;
  const organization = await loadAdmin<AdminOrganization>(path);
  const history = await loadAdmin<ModerationHistory>(`${path}/moderation`);
  if (!organization || !history) return <ServiceUnavailable />;
  const { ownerAccepted, hasOwner, status, businesses } = organization;
  const assisting = !ownerAccepted && status === 'ACTIVE';
  return (
    <AdminShell section="organizaciones" title={organization.name}>
      <p className="text-sm text-muted">{TYPE_LABELS[organization.type]}</p>
      {status === 'SUSPENDED' && (
        <Alert tone="warning" title="Suspendida">
          Nada de lo suyo se ve en el marketplace y su equipo no puede entrar al panel.
        </Alert>
      )}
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
        <ul className="grid gap-4">
          {businesses.map((business) => (
            <li key={business.id} className="grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words">{business.name}</span>
                <Badge tone={business.status === 'ACTIVE' ? 'brand' : 'neutral'}>
                  {STATUS_LABELS[business.status]}
                </Badge>
              </div>
              {(business.status === 'ACTIVE' || business.status === 'SUSPENDED') && (
                <Moderation
                  kind="businesses"
                  id={business.id}
                  name={business.name}
                  suspended={business.status === 'SUSPENDED'}
                />
              )}
            </li>
          ))}
        </ul>
      </Card>
      {assisting && !hasOwner && (
        <InviteOwner orgId={id} invitation={organization.ownerInvitation} />
      )}
      <ListingLimit orgId={id} current={organization.listingLimit} />
      {ownerAccepted && <LegalInfoReader orgId={id} />}
      {status !== 'CLOSED' && (
        <Card className="grid gap-3">
          <h2 className="font-semibold">Suspensión</h2>
          <p className="text-sm text-muted">
            Suspender la organización oculta todos sus negocios y cierra su panel. Si el problema es
            de un negocio o una publicación, suspende solo eso.
          </p>
          <Moderation
            kind="organizations"
            id={id}
            name={organization.name}
            suspended={status === 'SUSPENDED'}
          />
        </Card>
      )}
      <ModerationLog items={history.items} />
    </AdminShell>
  );
}
