-- Invitaciones al equipo y salida voluntaria (S2-12).
CREATE TRIGGER membership_invitations_updated_at BEFORE UPDATE ON membership_invitations
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
ALTER TABLE membership_invitations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Sin token_hash: el panel no lo necesita.
GRANT SELECT (id, organization_id, email, role_id, status, expires_at, created_at)
  ON membership_invitations TO app_user;
--> statement-breakpoint
CREATE POLICY membership_invitations_read ON membership_invitations FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id())
    AND (SELECT app.has_permission('members.manage')));
--> statement-breakpoint
-- Crea la invitación y anula la anterior al mismo correo, si la hay.
CREATE FUNCTION app.invite_member(invited_email text, invited_role text, token text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  actor uuid := app.current_user_id();
  invitation uuid;
BEGIN
  IF org IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'ORGANIZATION_NOT_FOUND';
  END IF;
  -- El mismo bloqueo que los cambios de miembros, y el permiso después de esperar.
  PERFORM 1 FROM public.organizations o WHERE o.id = org FOR UPDATE;
  IF NOT app.has_permission('members.manage') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'PERMISSION_REQUIRED';
  END IF;
  IF invited_role = 'OWNER' AND NOT app.has_permission('org.manage') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'OWNER_REQUIRED';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.memberships m JOIN public.users u ON u.id = m.user_id
    WHERE m.organization_id = org AND m.status <> 'REVOKED' AND lower(u.email) = lower(invited_email)
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'ALREADY_MEMBER';
  END IF;

  UPDATE public.membership_invitations i
  SET status = CASE WHEN i.expires_at <= now() THEN 'EXPIRED' ELSE 'REVOKED' END
  WHERE i.organization_id = org AND lower(i.email) = lower(invited_email) AND i.status = 'PENDING';

  INSERT INTO public.membership_invitations
    (organization_id, email, role_id, token_hash, expires_at, invited_by)
  SELECT org, lower(invited_email), r.id, token, now() + interval '7 days', actor
  FROM public.roles r WHERE r.code = invited_role
  RETURNING id INTO STRICT invitation;

  -- Sin el correo: la auditoría no guarda datos personales.
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
  VALUES (actor, 'USER', org, 'member.invited', 'membership_invitation', invitation,
    jsonb_build_object('role', invited_role));
  RETURN invitation;
END
$$;
--> statement-breakpoint
CREATE FUNCTION app.revoke_invitation(target uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  invited_role text;
BEGIN
  PERFORM 1 FROM public.organizations o WHERE o.id = org FOR UPDATE;
  IF NOT app.has_permission('members.manage') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'PERMISSION_REQUIRED';
  END IF;
  SELECT r.code INTO invited_role
  FROM public.membership_invitations i JOIN public.roles r ON r.id = i.role_id
  WHERE i.id = target AND i.organization_id = org AND i.status = 'PENDING';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'INVITATION_NOT_FOUND';
  END IF;
  IF invited_role = 'OWNER' AND NOT app.has_permission('org.manage') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'OWNER_REQUIRED';
  END IF;
  UPDATE public.membership_invitations SET status = 'REVOKED' WHERE id = target;
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id)
  VALUES (app.current_user_id(), 'USER', org, 'member.invitation_revoked',
    'membership_invitation', target);
END
$$;
--> statement-breakpoint
-- Al retirar a alguien o cambiar su rol, lo que invitó deja de valer: ya no tiene ese permiso.
CREATE FUNCTION app.revoke_invitations_of_member() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  UPDATE public.membership_invitations SET status = 'REVOKED'
  WHERE organization_id = NEW.organization_id AND invited_by = NEW.user_id AND status = 'PENDING';
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER memberships_revoke_invitations AFTER UPDATE ON memberships
  FOR EACH ROW WHEN (OLD.role_id <> NEW.role_id OR OLD.status <> NEW.status)
  EXECUTE FUNCTION app.revoke_invitations_of_member();
--> statement-breakpoint
-- Interna: invitaciones que todavía se pueden aceptar.
CREATE FUNCTION app.open_invitations()
RETURNS TABLE (id uuid, organization_id uuid, organization_name text, role_id uuid, role text,
  email text, token_hash text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT i.id, o.id, o.name, r.id, r.code, i.email, i.token_hash
  FROM public.membership_invitations i
  JOIN public.organizations o ON o.id = i.organization_id
  JOIN public.roles r ON r.id = i.role_id
  WHERE i.status = 'PENDING' AND i.expires_at > now() AND o.status = 'ACTIVE'
$$;
--> statement-breakpoint
-- Lo que muestra el enlace del correo, sin sesión. Quien tiene el enlace ya conoce ese correo.
-- Va en `pub` porque app_public no tiene acceso al esquema app.
CREATE FUNCTION pub.find_invitation(token text)
RETURNS TABLE (id uuid, organization_name text, role text, email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT i.id, i.organization_name, i.role, i.email FROM app.open_invitations() i
  WHERE i.token_hash = token
$$;
--> statement-breakpoint
-- Las dirigidas al correo de la cuenta, que ya está confirmado.
CREATE FUNCTION app.received_invitations()
RETURNS TABLE (id uuid, organization_name text, role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT i.id, i.organization_name, i.role
  FROM app.open_invitations() i
  JOIN public.users u ON u.id = app.account_user_id() AND lower(u.email) = lower(i.email)
  ORDER BY i.organization_name, i.id
$$;
--> statement-breakpoint
-- Solo la cuenta con ese correo: reenviar el enlace a otra persona no da acceso.
CREATE FUNCTION app.accept_invitation(target uuid) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.account_user_id();
  invitation record;
BEGIN
  PERFORM 1 FROM public.organizations o
  JOIN public.membership_invitations i ON i.organization_id = o.id
  WHERE i.id = target FOR UPDATE OF o;
  -- Después del bloqueo: pudo anularse mientras se esperaba.
  SELECT i.* INTO invitation FROM app.open_invitations() i
  JOIN public.users u ON u.id = actor AND lower(u.email) = lower(i.email)
  WHERE i.id = target;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'INVITATION_NOT_FOUND';
  END IF;

  UPDATE public.membership_invitations SET status = 'ACCEPTED' WHERE id = target;
  -- Quien ya fue miembro recupera su fila. Si sigue en el equipo, su rol no cambia.
  INSERT INTO public.memberships AS m (organization_id, user_id, role_id, created_by, updated_by)
  VALUES (invitation.organization_id, actor, invitation.role_id, actor, actor)
  ON CONFLICT ON CONSTRAINT memberships_organization_user_unique DO UPDATE
  SET role_id = excluded.role_id, status = 'ACTIVE', updated_by = actor
  WHERE m.status = 'REVOKED';

  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
  VALUES (actor, 'USER', invitation.organization_id, 'member.joined', 'membership_invitation',
    target, jsonb_build_object('role', invitation.role));
  RETURN invitation.organization_id;
END
$$;
--> statement-breakpoint
-- Cualquier miembro puede salir, salvo el último propietario.
CREATE FUNCTION app.leave_organization() RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  actor uuid := app.current_user_id();
  membership uuid;
BEGIN
  PERFORM 1 FROM public.organizations o WHERE o.id = org FOR UPDATE;
  UPDATE public.memberships m SET status = 'REVOKED', updated_by = actor
  WHERE m.organization_id = org AND m.user_id = actor AND m.status = 'ACTIVE'
  RETURNING m.id INTO membership;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'ORGANIZATION_NOT_FOUND';
  END IF;
  PERFORM app.require_active_owner(org);
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id)
  VALUES (actor, 'USER', org, 'member.left', 'membership', membership);
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.invite_member(text, text, text), app.revoke_invitation(uuid),
  app.revoke_invitations_of_member(), app.open_invitations(), pub.find_invitation(text),
  app.received_invitations(), app.accept_invitation(uuid), app.leave_organization() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.invite_member(text, text, text), app.revoke_invitation(uuid),
  app.received_invitations(), app.accept_invitation(uuid), app.leave_organization() TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION pub.find_invitation(text) TO app_public;
