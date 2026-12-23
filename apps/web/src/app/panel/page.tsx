import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { OrganizationSummary, ReceivedInvitation } from '@marketplace/contracts';
import { ButtonLink } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { ROLE_LABELS } from '@/features/panel/labels';
import { dataOrNull } from '@/features/panel/load-panel';
import { ReceivedInvitations } from '@/features/panel/received-invitations';
import { serverGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Tus organizaciones' };

/** Entrada al panel: con una sola organización, y sin invitaciones, va directo a ella. */
export default async function PanelEntryPage() {
  const [organizations, received] = await Promise.all([
    serverGet<{ items: OrganizationSummary[] }>('v1/orgs'),
    serverGet<{ items: ReceivedInvitation[] }>('v1/invitations'),
  ]);
  const own = dataOrNull(organizations);
  const invitations = dataOrNull(received);
  if (!own || !invitations) return <ServiceUnavailable />;
  const invited = invitations.items.length > 0;
  const [first, second] = own.items;
  if (!first && !invited) redirect('/panel/nueva');
  if (first && !second && !invited && first.status === 'ACTIVE') redirect(`/panel/${first.id}`);
  return (
    <div className="mx-auto grid max-w-2xl gap-6 px-4 py-10">
      <h1 className="text-2xl font-bold">Tus organizaciones</h1>
      <ReceivedInvitations items={invitations.items} />
      <ul className="grid gap-3">
        {own.items.map((item) => (
          <li key={item.id}>
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold break-words">
                  {item.status === 'ACTIVE' ? (
                    <Link href={`/panel/${item.id}`} className="text-brand-700 underline">
                      {item.name}
                    </Link>
                  ) : (
                    item.name
                  )}
                </p>
                <p className="text-sm text-muted">{ROLE_LABELS[item.role]}</p>
              </div>
              {item.status !== 'ACTIVE' && (
                <Badge tone="warning">
                  {item.status === 'SUSPENDED' ? 'Suspendida' : 'Cerrada'}
                </Badge>
              )}
            </Card>
          </li>
        ))}
      </ul>
      <div>
        <ButtonLink href="/panel/nueva" variant="secondary">
          {first ? 'Crear otra organización' : 'Crear una organización'}
        </ButtonLink>
      </div>
    </div>
  );
}
