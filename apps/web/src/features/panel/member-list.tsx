'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { Member, OrganizationRole } from '@marketplace/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/card';
import { SelectField } from '@/components/ui/field';
import { api, problemMessage, type ApiResult } from '@/lib/api';
import { ROLE_LABELS } from './labels';

export function MemberList({
  orgId,
  members,
  ownUserId,
  canManage,
  isOwner,
}: {
  orgId: string;
  members: Member[];
  ownUserId: string;
  canManage: boolean;
  isOwner: boolean;
}) {
  return (
    <ul className="grid gap-3">
      {members.map((member) => (
        <li key={member.id}>
          <MemberCard
            // Tras guardar, el rol recibido del servidor reinicia los controles.
            key={member.role}
            orgId={orgId}
            member={member}
            own={member.userId === ownUserId}
            // La API aplica la misma regla: solo un propietario cambia a otro propietario.
            editable={canManage && (isOwner || member.role !== 'OWNER')}
            isOwner={isOwner}
          />
        </li>
      ))}
    </ul>
  );
}

function MemberCard({
  orgId,
  member,
  own,
  editable,
  isOwner,
}: {
  orgId: string;
  member: Member;
  own: boolean;
  editable: boolean;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [role, setRole] = useState<OrganizationRole>(member.role);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const busy = sending || refreshing;
  const name = member.fullName ?? member.email ?? 'Persona sin nombre';
  const path = `v1/orgs/${orgId}/members/${member.id}`;

  async function run(request: Promise<ApiResult<unknown>>, done: () => void) {
    setSending(true);
    setMessage(null);
    const result = await request;
    setSending(false);
    if (!result.ok) return setMessage(problemMessage(result.problem));
    startTransition(done);
  }

  const roles = (Object.keys(ROLE_LABELS) as OrganizationRole[]).filter(
    (value) => isOwner || value !== 'OWNER',
  );
  return (
    <Card className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold break-words">
            {name}
            {own && <span className="font-normal text-muted"> (tú)</span>}
          </p>
          {member.email && <p className="text-sm break-all text-muted">{member.email}</p>}
        </div>
        <div className="flex gap-2">
          {member.status === 'SUSPENDED' && <Badge tone="warning">Suspendido</Badge>}
          <Badge tone={member.role === 'OWNER' ? 'brand' : 'neutral'}>
            {ROLE_LABELS[member.role]}
          </Badge>
        </div>
      </div>
      {message && <Alert tone="error">{message}</Alert>}
      {(editable || own) && !confirming && (
        <div className="flex flex-wrap items-end gap-3">
          {editable && (
            <>
              <SelectField
                label={`Rol de ${name}`}
                value={role}
                disabled={busy}
                onChange={(event) => setRole(event.target.value as OrganizationRole)}
              >
                {roles.map((value) => (
                  <option key={value} value={value}>
                    {ROLE_LABELS[value]}
                  </option>
                ))}
              </SelectField>
              <Button
                variant="secondary"
                disabled={busy || role === member.role}
                onClick={() => run(api(path, { role }, 'PATCH'), () => router.refresh())}
              >
                {busy ? 'Guardando…' : 'Guardar rol'}
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            aria-label={own ? undefined : `Retirar a ${name}`}
            disabled={busy}
            onClick={() => setConfirming(true)}
          >
            {own ? 'Salir de la organización' : 'Retirar'}
          </Button>
        </div>
      )}
      {(editable || own) && confirming && (
        <div className="grid gap-3" role="group" aria-label="Confirmar retiro">
          <p className="text-sm">
            {own
              ? 'Dejarás de ver esta organización de inmediato. Para volver necesitarás otra invitación.'
              : `${name} dejará de tener acceso a esta organización de inmediato.`}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="danger"
              disabled={busy}
              onClick={() =>
                run(api(own ? `v1/orgs/${orgId}/leave` : `${path}/revoke`, {}), () =>
                  own ? router.replace('/panel') : router.refresh(),
                )
              }
            >
              {busy ? (own ? 'Saliendo…' : 'Retirando…') : own ? 'Sí, salir' : 'Sí, retirar'}
            </Button>
            <Button
              variant="secondary"
              autoFocus
              disabled={busy}
              onClick={() => {
                setConfirming(false);
                setMessage(null);
              }}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
