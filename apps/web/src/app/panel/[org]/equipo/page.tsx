import type { Metadata } from 'next';
import type { Invitation, Member } from '@marketplace/contracts';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { Invitations } from '@/features/panel/invitations';
import { dataOrNull, loadPanel } from '@/features/panel/load-panel';
import { MemberList } from '@/features/panel/member-list';
import { PanelShell } from '@/features/panel/panel-shell';
import { serverGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Equipo' };

export default async function TeamPage({ params }: PageProps<'/panel/[org]/equipo'>) {
  const panel = await loadPanel((await params).org);
  if (!panel) return <ServiceUnavailable />;
  const { organization, me } = panel;
  const canManage = organization.permissions.includes('members.manage');
  const isOwner = organization.permissions.includes('org.manage');
  const path = `v1/orgs/${organization.id}`;
  const [members, pending] = await Promise.all([
    serverGet<{ items: Member[] }>(`${path}/members`),
    canManage ? serverGet<{ items: Invitation[] }>(`${path}/invitations`) : null,
  ]);
  const team = dataOrNull(members);
  const invitations = pending && dataOrNull(pending);
  if (!team || (canManage && !invitations)) return <ServiceUnavailable />;
  return (
    <PanelShell panel={panel} section="equipo" title="Equipo">
      <MemberList
        orgId={organization.id}
        members={team.items}
        ownUserId={me.id}
        canManage={canManage}
        isOwner={isOwner}
      />
      {invitations && (
        <Invitations orgId={organization.id} items={invitations.items} isOwner={isOwner} />
      )}
    </PanelShell>
  );
}
