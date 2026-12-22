-- Organizaciones (S2-01): alta, miembros y datos legales.
-- Errores para la API: SQLSTATE MP403, MP404 y MP409; el mensaje es un código, no un texto visible.
ALTER TABLE organization_legal_info ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE TRIGGER organization_legal_info_updated_at BEFORE UPDATE ON organization_legal_info
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
GRANT SELECT ON organization_legal_info TO app_user;
--> statement-breakpoint
-- Solo el propietario. La plataforma los leerá con función y motivo.
CREATE POLICY organization_legal_info_owner ON organization_legal_info FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id())
    AND (SELECT app.has_permission('org.manage')));
--> statement-breakpoint
-- Alta por el propietario, desde la cuenta. Crea organización, datos legales y membresía OWNER.
CREATE FUNCTION app.create_organization(
  org_name text, org_type text, legal_name text, document_type text, document_number text,
  notification_address text, phone text
) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.account_user_id();
  org uuid;
  violated text;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'ACCOUNT_REQUIRED';
  END IF;

  INSERT INTO public.organizations (name, type, owner_accepted_at, created_by, updated_by)
  VALUES (org_name, org_type, now(), actor, actor)
  RETURNING id INTO org;

  BEGIN
    INSERT INTO public.organization_legal_info
      (organization_id, legal_name, document_type, document_number, notification_address, phone)
    VALUES (org, legal_name, document_type, document_number, notification_address, phone);
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
    IF violated <> 'organization_legal_info_document_unique' THEN RAISE; END IF;
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'DOCUMENT_ALREADY_REGISTERED';
  END;

  INSERT INTO public.memberships (organization_id, user_id, role_id, created_by, updated_by)
  SELECT org, actor, r.id, actor, actor FROM public.roles r WHERE r.code = 'OWNER';

  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id)
  VALUES (actor, 'USER', org, 'organization.created', 'organization', org);
  RETURN org;
END
$$;
--> statement-breakpoint
-- Los perfiles ajenos no se leen con RLS: esta función entrega solo lo necesario del equipo.
CREATE FUNCTION app.organization_members()
RETURNS TABLE (id uuid, user_id uuid, full_name text, email text, role text, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT m.id, m.user_id, p.full_name,
    CASE WHEN app.has_permission('members.manage') THEN u.email END,
    r.code, m.status
  FROM public.memberships m
  JOIN public.roles r ON r.id = m.role_id
  JOIN public.users u ON u.id = m.user_id
  LEFT JOIN public.user_profiles p ON p.user_id = m.user_id
  WHERE m.organization_id = app.current_org_id() AND m.status <> 'REVOKED'
  ORDER BY m.created_at, m.id
$$;
--> statement-breakpoint
-- Comprueba permiso y propiedad, y bloquea la organización: dos cambios simultáneos no pueden
-- dejarla sin propietario. Uso interno; ningún rol de ejecución la recibe.
CREATE FUNCTION app.lock_member(target uuid) RETURNS TABLE (user_id uuid, role text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  actor_is_owner boolean;
BEGIN
  IF org IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'ORGANIZATION_NOT_FOUND';
  END IF;
  PERFORM 1 FROM public.organizations o WHERE o.id = org FOR UPDATE;
  -- Después del bloqueo: otra transacción pudo retirar el permiso mientras se esperaba.
  IF NOT app.has_permission('members.manage') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'PERMISSION_REQUIRED';
  END IF;

  SELECT m.user_id, r.code INTO lock_member.user_id, lock_member.role
  FROM public.memberships m JOIN public.roles r ON r.id = m.role_id
  WHERE m.id = target AND m.organization_id = org AND m.status <> 'REVOKED';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'MEMBER_NOT_FOUND';
  END IF;

  actor_is_owner := app.has_permission('org.manage');
  IF lock_member.role = 'OWNER' AND NOT actor_is_owner THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'OWNER_REQUIRED';
  END IF;
  RETURN NEXT;
END
$$;
--> statement-breakpoint
-- Se llama con la organización bloqueada, después del cambio.
CREATE FUNCTION app.require_active_owner(org uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.memberships m
    JOIN public.roles r ON r.id = m.role_id
    JOIN public.users u ON u.id = m.user_id
    WHERE m.organization_id = org AND m.status = 'ACTIVE'
      AND r.code = 'OWNER' AND u.status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'LAST_OWNER';
  END IF;
END
$$;
--> statement-breakpoint
CREATE FUNCTION app.change_member_role(target uuid, new_role text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  actor uuid := app.current_user_id();
  member record;
BEGIN
  SELECT * INTO member FROM app.lock_member(target);
  IF new_role = 'OWNER' AND NOT app.has_permission('org.manage') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'OWNER_REQUIRED';
  END IF;
  IF member.role = new_role THEN RETURN; END IF;

  UPDATE public.memberships m SET role_id = r.id, updated_by = actor
  FROM public.roles r WHERE m.id = target AND r.code = new_role;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'ROLE_NOT_FOUND';
  END IF;
  PERFORM app.require_active_owner(org);

  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
  VALUES (actor, 'USER', org, 'member.role_changed', 'membership', target,
    jsonb_build_object('from', member.role, 'to', new_role));
END
$$;
--> statement-breakpoint
CREATE FUNCTION app.revoke_member(target uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  actor uuid := app.current_user_id();
  member record;
BEGIN
  SELECT * INTO member FROM app.lock_member(target);
  UPDATE public.memberships SET status = 'REVOKED', updated_by = actor WHERE id = target;
  PERFORM app.require_active_owner(org);

  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
  VALUES (actor, 'USER', org, 'member.revoked', 'membership', target,
    jsonb_build_object('role', member.role));
END
$$;
--> statement-breakpoint
-- El cierre por defecto de 0000 cubre las funciones nuevas; se repite por si cambia el dueño.
REVOKE ALL ON FUNCTION
  app.create_organization(text, text, text, text, text, text, text), app.organization_members(),
  app.lock_member(uuid), app.require_active_owner(uuid),
  app.change_member_role(uuid, text), app.revoke_member(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION
  app.create_organization(text, text, text, text, text, text, text), app.organization_members(),
  app.change_member_role(uuid, text), app.revoke_member(uuid) TO app_user;
