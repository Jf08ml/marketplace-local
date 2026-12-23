import type { Metadata } from 'next';
import type { ListingReview as Review } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { AdminShell } from '@/features/admin/admin-shell';
import { ListingReview } from '@/features/admin/listing-review';
import { loadAdmin } from '@/features/admin/load-admin';
import { loadCategories, loadServiceTypes } from '@/features/businesses/load-business';
import { STATUS_LABELS, statusTone } from '@/features/listings/labels';
import { ListingDetails } from '@/features/listings/listing-details';

export const metadata: Metadata = { title: 'Revisar publicación' };

export default async function ListingReviewPage({
  params,
}: PageProps<'/admin/publicaciones/[id]'>) {
  const { id } = await params;
  const review = await loadAdmin<Review>(`listings/${encodeURIComponent(id)}`);
  const [categories, serviceTypes] = await Promise.all([loadCategories(), loadServiceTypes()]);
  if (!review || !categories || !serviceTypes) return <ServiceUnavailable />;
  const { listing, business } = review;
  return (
    <AdminShell section="publicaciones" title={listing.title}>
      <div>
        <Badge tone={statusTone(listing.status)}>{STATUS_LABELS[listing.status]}</Badge>
      </div>
      {listing.statusReason && (
        <Alert tone="warning" title="Motivo del rechazo">
          {listing.statusReason}
        </Alert>
      )}
      {listing.status === 'PENDING_REVIEW' &&
        (business.status === 'ACTIVE' ? (
          <ListingReview id={id} />
        ) : (
          <Alert>Primero hay que verificar el negocio.</Alert>
        ))}
      <ListingDetails
        orgId=""
        listing={listing}
        businessName={business.name}
        canEdit={false}
        categories={categories}
        serviceTypes={serviceTypes}
      />
    </AdminShell>
  );
}
