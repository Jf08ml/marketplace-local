import type { Metadata } from 'next';
import type { Member } from '@marketplace/contracts';
import { ServiceUnavailable } from '@/features/account/service-unavailable';
import { dataOrNull, loadPanel } from '@/features/panel/load-panel';
import { MemberList } from '@/features/panel/member-list';
import { PanelShell } from '@/features/panel/panel-shell';
import { serverGet } from '@/lib/server-api';

export const metadata: Metadata = { title: 'Equipo' };

export default async function TeamPage({ params }: PageProps<'/panel/[org]/equipo'>) {
  const panel = await loadPanel((await params).org);
  if (!panel) return <ServiceUnavailable />;
  const { organization, me } = panel;
  const team = dataOrNull(
    await serverGet<{ items: Member[] }>(`v1/orgs/${organization.id}/members`),
  );
  if (!team) return <ServiceUnavailable />;
  return (
    <PanelShell panel={panel} section="equipo" title="Equipo">
      <MemberList
        orgId={organization.id}
        members={team.items}
        ownUserId={me.id}
        canManage={organization.permissions.includes('members.manage')}
        isOwner={organization.permissions.includes('org.manage')}
      />
      {organization.permissions.includes('members.manage') && (
        <p className="text-sm text-muted">Todavía no se puede invitar a otras personas.</p>
      )}
    </PanelShell>
  );
}
