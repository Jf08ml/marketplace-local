import type { Metadata } from 'next';
import type { AdminOrganizationSummary } from '@marketplace/contracts';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { TextField } from '@/components/ui/field';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { AdminShell } from '@/features/admin/admin-shell';
import { loadAdmin } from '@/features/admin/load-admin';
import { CreateAssistedOrganization } from '@/features/admin/organization-forms';
import { TYPE_LABELS } from '@/features/panel/labels';

export const metadata: Metadata = { title: 'Organizaciones' };

export default async function OrganizationsPage({
  searchParams,
}: PageProps<'/admin/organizaciones'>) {
  const { buscar } = await searchParams;
  const search = typeof buscar === 'string' ? buscar.trim().slice(0, 120) : '';
  const data = await loadAdmin<{ items: AdminOrganizationSummary[] }>(
    `organizations?q=${encodeURIComponent(search)}`,
  );
  if (!data) return <ServiceUnavailable />;
  return (
    <AdminShell section="organizaciones" title="Organizaciones">
      <form role="search" className="flex flex-wrap items-end gap-3">
        <TextField
          key={search}
          label="Buscar por nombre"
          name="buscar"
          type="search"
          defaultValue={search}
          className="min-w-0 flex-1"
        />
        <Button type="submit" variant="secondary">
          Buscar
        </Button>
      </form>
      {data.items.length === 0 && <p className="text-muted">No hay organizaciones.</p>}
      <ul className="grid gap-3">
        {data.items.map(({ id, name, type, status, ownerAccepted }) => (
          <li key={id}>
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <Link
                  href={`/admin/organizaciones/${id}`}
                  className="font-semibold break-words text-brand-700 underline"
                >
                  {name}
                </Link>
                <p className="text-sm text-muted">{TYPE_LABELS[type]}</p>
              </div>
              {status !== 'ACTIVE' ? (
                <Badge tone="warning">{status === 'SUSPENDED' ? 'Suspendida' : 'Cerrada'}</Badge>
              ) : (
                !ownerAccepted && <Badge tone="accent">Sin aceptar</Badge>
              )}
            </Card>
          </li>
        ))}
      </ul>
      {data.items.length === 50 && (
        <p className="text-sm text-muted">Se muestran las 50 más recientes. Busca por nombre.</p>
      )}
      <CreateAssistedOrganization />
    </AdminShell>
  );
}
