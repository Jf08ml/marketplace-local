import type { Metadata } from 'next';
import type { ListingReview as Review, ModerationHistory } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { AdminShell } from '@/features/admin/admin-shell';
import { ListingReview } from '@/features/admin/listing-review';
import { loadAdmin } from '@/features/admin/load-admin';
import { Moderation } from '@/features/admin/moderation';
import { ModerationLog } from '@/features/admin/moderation-log';
import { loadCategories, loadServiceTypes } from '@/features/businesses/load-business';
import { STATUS_LABELS, statusTone } from '@/features/listings/labels';
import { ListingDetails } from '@/features/listings/listing-details';

export const metadata: Metadata = { title: 'Publicación' };

export default async function ListingReviewPage({
  params,
}: PageProps<'/admin/publicaciones/[id]'>) {
  const { id } = await params;
  const path = `listings/${encodeURIComponent(id)}`;
  const review = await loadAdmin<Review>(path);
  const history = await loadAdmin<ModerationHistory>(`${path}/moderation`);
  const [categories, serviceTypes] = await Promise.all([loadCategories(), loadServiceTypes()]);
  if (!review || !history || !categories || !serviceTypes) return <ServiceUnavailable />;
  const { listing, business } = review;
  return (
    <AdminShell section="publicaciones" title={listing.title}>
      <div>
        <Badge tone={statusTone(listing.status)}>{STATUS_LABELS[listing.status]}</Badge>
      </div>
      {listing.statusReason && (
        <Alert
          tone="warning"
          title={`Motivo ${listing.status === 'SUSPENDED' ? 'de la suspensión' : 'del rechazo'}`}
        >
          {listing.statusReason}
        </Alert>
      )}
      {listing.status === 'PENDING_REVIEW' &&
        (business.status === 'ACTIVE' ? (
          <ListingReview id={id} />
        ) : (
          <Alert>Primero hay que verificar el negocio.</Alert>
        ))}
      {(listing.status === 'PUBLISHED' || listing.status === 'SUSPENDED') && (
        <Moderation
          kind="listings"
          id={id}
          name={listing.title}
          suspended={listing.status === 'SUSPENDED'}
        />
      )}
      <ListingDetails
        orgId=""
        listing={listing}
        businessName={business.name}
        canEdit={false}
        categories={categories}
        serviceTypes={serviceTypes}
      />
      <ModerationLog items={history.items} />
    </AdminShell>
  );
}
