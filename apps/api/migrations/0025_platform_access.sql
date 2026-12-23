-- Panel de plataforma, verificación e incorporación asistida (S3-02).
CREATE TRIGGER business_verifications_updated_at BEFORE UPDATE ON business_verifications
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
ALTER TABLE business_verifications ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- La organización no ve quién revisó ni cómo.
GRANT SELECT (id, organization_id, business_id, status, message_to_business, submitted_at)
  ON business_verifications TO app_user;
--> statement-breakpoint
CREATE POLICY business_verifications_read ON business_verifications FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id()));
--> statement-breakpoint

-- Carga asistida -----------------------------------------------------------------------------

-- Una organización que su propietario todavía no acepta la prepara la plataforma desde el mismo
-- panel (documento 03, §7.6). La API exige además el segundo factor. Termina sola al aceptar.
CREATE FUNCTION app.is_assisted_org(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT app.is_platform_admin() AND EXISTS (
    SELECT 1 FROM public.organizations o
    WHERE o.id = target AND o.status = 'ACTIVE' AND o.owner_accepted_at IS NULL
  ) AND NOT EXISTS (
    SELECT 1 FROM public.memberships m
    WHERE m.organization_id = target AND m.user_id = app.current_user_id() AND m.status = 'ACTIVE')
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.current_org_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT o.id FROM public.organizations o
  WHERE o.id = app.context_id('org_id') AND o.status = 'ACTIVE' AND (
    EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.organization_id = o.id AND m.user_id = app.current_user_id() AND m.status = 'ACTIVE')
    OR (o.owner_accepted_at IS NULL AND app.is_assisted_org(o.id)))
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.has_permission(permission_code text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships m
    JOIN public.role_permissions rp ON rp.role_id = m.role_id
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE m.organization_id = app.current_org_id()
      AND m.user_id = app.current_user_id()
      AND m.status = 'ACTIVE'
      AND p.code = permission_code
  ) OR (permission_code IN ('listings.edit', 'imports.run', 'business.manage')
    AND app.is_assisted_org(app.current_org_id()))
$$;
--> statement-breakpoint
-- Uso interno: quién actúa, o error.
CREATE FUNCTION app.require_platform_admin() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF NOT app.is_platform_admin() THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'PLATFORM_REQUIRED';
  END IF;
  RETURN app.current_user_id();
END
$$;
--> statement-breakpoint
CREATE FUNCTION app.create_assisted_organization(org_name text, org_type text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.require_platform_admin();
  org uuid;
BEGIN
  INSERT INTO public.organizations (name, type, created_by, updated_by)
  VALUES (org_name, org_type, actor, actor) RETURNING id INTO org;
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id)
  VALUES (actor, 'PLATFORM', org, 'organization.created', 'organization', org);
  RETURN org;
END
$$;
--> statement-breakpoint
-- Solo hay una invitación de propietario vigente: la nueva anula la anterior, aunque cambie el
-- correo. Si ya entró un propietario, la plataforma deja de invitar.
CREATE FUNCTION app.invite_owner(target uuid, invited_email text, token text) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.require_platform_admin();
  organization record;
  invitation uuid;
BEGIN
  SELECT o.* INTO organization FROM public.organizations o WHERE o.id = target FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'ORGANIZATION_NOT_FOUND';
  END IF;
  IF organization.owner_accepted_at IS NOT NULL OR organization.status <> 'ACTIVE' OR EXISTS (
    SELECT 1 FROM public.memberships m JOIN public.roles r ON r.id = m.role_id
    WHERE m.organization_id = target AND m.status = 'ACTIVE' AND r.code = 'OWNER'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'OWNER_ALREADY_JOINED';
  END IF;

  UPDATE public.membership_invitations i
  SET status = CASE WHEN i.expires_at <= now() THEN 'EXPIRED' ELSE 'REVOKED' END
  WHERE i.organization_id = target AND i.status = 'PENDING';
  INSERT INTO public.membership_invitations
    (organization_id, email, role_id, token_hash, expires_at, invited_by)
  SELECT target, lower(invited_email), r.id, token, now() + interval '7 days', actor
  FROM public.roles r WHERE r.code = 'OWNER'
  RETURNING id INTO STRICT invitation;
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
  VALUES (actor, 'PLATFORM', target, 'member.invited', 'membership_invitation', invitation,
    jsonb_build_object('role', 'OWNER'));
  RETURN organization.name;
END
$$;
--> statement-breakpoint
CREATE FUNCTION app.set_listing_limit(target uuid, new_limit integer, reason text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.require_platform_admin();
  previous integer;
BEGIN
  SELECT o.listing_limit INTO previous FROM public.organizations o WHERE o.id = target FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'ORGANIZATION_NOT_FOUND';
  END IF;
  UPDATE public.organizations SET listing_limit = new_limit, updated_by = actor WHERE id = target;
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
  VALUES (actor, 'PLATFORM', target, 'organization.listing_limit_changed', 'organization', target,
    jsonb_build_object('from', previous, 'to', new_limit, 'reason', reason));
END
$$;
--> statement-breakpoint
-- La auditoría queda en la misma transacción que entrega los datos.
CREATE FUNCTION app.read_legal_info(target uuid, reason text)
RETURNS TABLE (legal_name text, document_type text, document_number text,
  notification_address text, city_id uuid, city text, department text, phone text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.require_platform_admin();
BEGIN
  IF coalesce(char_length(btrim(reason)), 0) < 10 THEN
    RAISE EXCEPTION USING ERRCODE = 'MP400', MESSAGE = 'REASON_REQUIRED';
  END IF;
  RETURN QUERY SELECT l.legal_name, l.document_type, l.document_number, l.notification_address,
    c.id, c.name, d.name, l.phone
  FROM public.organization_legal_info l
  JOIN public.cities c ON c.id = l.notification_city_id
  JOIN public.departments d ON d.id = c.department_id
  WHERE l.organization_id = target;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'LEGAL_INFO_NOT_FOUND';
  END IF;
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
  VALUES (actor, 'PLATFORM', target, 'organization.legal_info_read', 'organization', target,
    jsonb_build_object('reason', btrim(reason)));
END
$$;
--> statement-breakpoint

-- Datos legales y aceptación -----------------------------------------------------------------

-- La primera vez, el propietario acepta la organización que preparó la plataforma. Después,
-- cambiar nombre legal o documento obliga a comprobarlos de nuevo (documento 05, F4).
CREATE FUNCTION app.save_legal_info(new_name text, new_type text, new_number text,
  new_address text, new_city uuid, new_phone text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  actor uuid := app.current_user_id();
  accepted timestamptz;
  previous record;
  violated text;
BEGIN
  SELECT o.owner_accepted_at INTO accepted FROM public.organizations o WHERE o.id = org FOR UPDATE;
  IF NOT app.has_permission('org.manage') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'OWNER_REQUIRED';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.cities c WHERE c.id = new_city) THEN
    RAISE EXCEPTION USING ERRCODE = 'MP400', MESSAGE = 'CITY_NOT_FOUND';
  END IF;
  SELECT l.* INTO previous FROM public.organization_legal_info l WHERE l.organization_id = org;
  BEGIN
    INSERT INTO public.organization_legal_info
      (organization_id, legal_name, document_type, document_number, notification_address,
       notification_city_id, phone)
    VALUES (org, new_name, new_type, new_number, new_address, new_city, new_phone)
    ON CONFLICT (organization_id) DO UPDATE
    SET legal_name = excluded.legal_name, document_type = excluded.document_type,
      document_number = excluded.document_number, phone = excluded.phone,
      notification_address = excluded.notification_address,
      notification_city_id = excluded.notification_city_id;
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
    IF violated <> 'organization_legal_info_document_unique' THEN RAISE; END IF;
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'DOCUMENT_ALREADY_REGISTERED';
  END;

  IF accepted IS NULL THEN
    UPDATE public.organizations SET owner_accepted_at = now(), updated_by = actor WHERE id = org;
  ELSIF (previous.legal_name, previous.document_type, previous.document_number)
    IS DISTINCT FROM (new_name, new_type, new_number) THEN
    UPDATE public.businesses SET verified_at = NULL
    WHERE organization_id = org AND verified_at IS NOT NULL;
    -- Lo que se estaba revisando ya no es lo que vio el revisor.
    UPDATE public.business_verifications
    SET status = 'SUBMITTED', reviewed_by = NULL
    WHERE organization_id = org AND status = 'IN_REVIEW';
    INSERT INTO public.business_verifications (organization_id, business_id, submitted_by)
    SELECT org, b.id, actor FROM public.businesses b
    WHERE b.organization_id = org AND b.status = 'ACTIVE' AND NOT EXISTS (
      SELECT 1 FROM public.business_verifications v
      WHERE v.business_id = b.id AND v.status IN ('SUBMITTED', 'IN_REVIEW', 'NEEDS_INFO'));
  END IF;
  -- Sin los valores: la auditoría no guarda datos personales.
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id)
  VALUES (actor, 'USER', org, CASE WHEN accepted IS NULL THEN 'organization.accepted'
    ELSE 'organization.legal_info_changed' END, 'organization', org);
END
$$;
--> statement-breakpoint

-- Verificación -------------------------------------------------------------------------------

-- Requisitos del documento 05, F3. Los datos legales existen si el propietario ya aceptó.
CREATE FUNCTION app.is_business_complete(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.businesses b
    JOIN public.organizations o ON o.id = b.organization_id
    JOIN public.organization_legal_info l ON l.organization_id = o.id
    JOIN public.business_categories c ON c.business_id = b.id AND c.is_primary
    WHERE b.id = target AND o.owner_accepted_at IS NOT NULL AND b.whatsapp_phone IS NOT NULL AND (
      EXISTS (SELECT 1 FROM public.service_coverage_areas a WHERE a.business_id = b.id)
      OR EXISTS (
        SELECT 1 FROM public.branches r JOIN public.business_locations p ON p.branch_id = r.id
        WHERE r.business_id = b.id AND r.status = 'ACTIVE' AND p.visibility = 'PUBLIC')))
$$;
--> statement-breakpoint
-- Envía o reenvía. En una revisión de datos legales el negocio sigue activo.
CREATE FUNCTION app.submit_verification(target uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  actor uuid := app.current_user_id();
  current_status text;
  verification uuid;
BEGIN
  PERFORM 1 FROM public.organizations o WHERE o.id = org FOR UPDATE;
  SELECT b.status INTO current_status FROM public.businesses b
  WHERE b.id = target AND b.organization_id = org FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'BUSINESS_NOT_FOUND';
  END IF;
  IF NOT app.has_permission('business.manage') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'PERMISSION_REQUIRED';
  END IF;
  IF NOT app.is_business_complete(target) THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'BUSINESS_INCOMPLETE';
  END IF;

  IF current_status IN ('DRAFT', 'REJECTED') THEN
    INSERT INTO public.business_verifications (organization_id, business_id, submitted_by)
    VALUES (org, target, actor) RETURNING id INTO verification;
    UPDATE public.businesses SET status = 'PENDING_VERIFICATION', updated_by = actor
    WHERE id = target;
  ELSIF current_status IN ('PENDING_VERIFICATION', 'ACTIVE') THEN
    UPDATE public.business_verifications
    SET status = 'SUBMITTED', submitted_by = actor, submitted_at = now(), reviewed_by = NULL
    WHERE business_id = target AND status = 'NEEDS_INFO' RETURNING id INTO verification;
  END IF;
  IF verification IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'VERIFICATION_NOT_ALLOWED';
  END IF;
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id)
  VALUES (actor, 'USER', org, 'business.verification_submitted', 'business', target);
END
$$;
--> statement-breakpoint
CREATE FUNCTION app.take_verification(target uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.require_platform_admin();
  verification record;
BEGIN
  UPDATE public.business_verifications v SET status = 'IN_REVIEW', reviewed_by = actor
  WHERE v.id = target AND v.status = 'SUBMITTED' RETURNING v.* INTO verification;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'VERIFICATION_CHANGED';
  END IF;
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id)
  VALUES (actor, 'PLATFORM', verification.organization_id, 'business.verification_taken',
    'business', verification.business_id);
END
$$;
--> statement-breakpoint
-- Decide y devuelve a quién avisar. La plataforma no lee correos de otra forma.
CREATE FUNCTION app.decide_verification(target uuid, decision text, review_method text,
  checks jsonb, review_message text) RETURNS TABLE (email text, business_name text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.require_platform_admin();
  verification record;
  business record;
  org uuid;
BEGIN
  SELECT v.organization_id INTO org FROM public.business_verifications v WHERE v.id = target;
  -- El mismo orden de bloqueo que al publicar: nada queda en revisión por llegar a la vez.
  PERFORM 1 FROM public.organizations o WHERE o.id = org FOR UPDATE;
  SELECT v.* INTO verification FROM public.business_verifications v
  WHERE v.id = target AND v.status = 'IN_REVIEW' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'VERIFICATION_CHANGED';
  END IF;
  SELECT b.* INTO business FROM public.businesses b WHERE b.id = verification.business_id FOR UPDATE;
  IF business.status NOT IN ('PENDING_VERIFICATION', 'ACTIVE') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'VERIFICATION_CHANGED';
  END IF;

  IF decision = 'APPROVE' THEN
    -- Pudo editarse después de enviarlo.
    IF NOT app.is_business_complete(business.id) THEN
      RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'BUSINESS_INCOMPLETE';
    END IF;
    UPDATE public.business_verifications SET status = 'APPROVED', method = review_method,
      checklist = checks, message_to_business = NULL, reviewed_by = actor, reviewed_at = now()
    WHERE id = target;
    UPDATE public.businesses SET status = 'ACTIVE', verified_at = now() WHERE id = business.id;
    IF business.status = 'PENDING_VERIFICATION' THEN
      WITH published AS (
        UPDATE public.listings l SET status = 'PUBLISHED',
          published_at = coalesce(l.published_at, now())
        WHERE l.business_id = business.id AND l.status = 'PENDING_REVIEW'
          AND NOT app.has_listing_alert(l.title, l.description, l.brand, l.model_reference)
        RETURNING l.id)
      INSERT INTO public.audit_logs
        (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
      SELECT actor, 'PLATFORM', org, 'listing.status_changed', 'listing', p.id,
        jsonb_build_object('from', 'PENDING_REVIEW', 'to', 'PUBLISHED')
      FROM published p;
    END IF;
  ELSIF decision = 'REQUEST_INFO' THEN
    UPDATE public.business_verifications SET status = 'NEEDS_INFO',
      message_to_business = review_message, reviewed_by = actor, reviewed_at = now()
    WHERE id = target;
  ELSIF decision = 'REJECT' AND business.status = 'PENDING_VERIFICATION' THEN
    UPDATE public.business_verifications SET status = 'REJECTED',
      message_to_business = review_message, reviewed_by = actor, reviewed_at = now()
    WHERE id = target;
    UPDATE public.businesses SET status = 'REJECTED' WHERE id = business.id;
  ELSE
    -- Un negocio activo no se rechaza: se pide información o se suspende (S4-06).
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'ACTIVE_NOT_REJECTABLE';
  END IF;

  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
  VALUES (actor, 'PLATFORM', org, 'business.verification_decided', 'business', business.id,
    jsonb_build_object('decision', decision, 'method', review_method, 'checks', checks));
  RETURN QUERY SELECT u.email, business.name
  FROM public.memberships m
  JOIN public.roles r ON r.id = m.role_id AND r.code = 'OWNER'
  JOIN public.users u ON u.id = m.user_id AND u.status = 'ACTIVE'
  WHERE m.organization_id = org AND m.status = 'ACTIVE';
END
$$;
--> statement-breakpoint
-- Publicaciones retenidas por una alerta. Las de un negocio sin verificar esperan a su aprobación.
CREATE FUNCTION app.review_listing(target uuid, approve boolean, reason text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.require_platform_admin();
  org uuid;
  next_status text := CASE WHEN approve THEN 'PUBLISHED' ELSE 'REJECTED' END;
BEGIN
  SELECT l.organization_id INTO org FROM public.listings l WHERE l.id = target;
  PERFORM 1 FROM public.organizations o WHERE o.id = org FOR UPDATE;
  UPDATE public.listings l SET status = next_status, status_reason = reason,
    published_at = CASE WHEN approve THEN coalesce(l.published_at, now()) ELSE l.published_at END
  FROM public.businesses b
  WHERE l.id = target AND l.status = 'PENDING_REVIEW'
    AND b.id = l.business_id AND b.status = 'ACTIVE';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'LISTING_CHANGED';
  END IF;
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
  VALUES (actor, 'PLATFORM', org, 'listing.status_changed', 'listing', target,
    jsonb_build_object('from', 'PENDING_REVIEW', 'to', next_status));
END
$$;
--> statement-breakpoint

-- Lectura de la plataforma -------------------------------------------------------------------

-- Solo lectura; los cambios pasan por las funciones de arriba.
GRANT SELECT ON businesses, business_categories, branches, business_locations, service_profiles,
  service_profile_types, service_coverage_areas, listings, listing_images, product_offers,
  service_offers, business_verifications TO app_platform;
--> statement-breakpoint
GRANT SELECT (id, organization_id, purpose, status, variants, visibility)
  ON media_assets TO app_platform;
--> statement-breakpoint
GRANT SELECT (id, organization_id, email, role_id, status, expires_at)
  ON membership_invitations TO app_platform;
--> statement-breakpoint
DO $$
DECLARE
  target text;
BEGIN
  FOREACH target IN ARRAY ARRAY['businesses', 'business_categories', 'branches',
    'business_locations', 'service_profiles', 'service_profile_types', 'service_coverage_areas',
    'listings', 'listing_images', 'product_offers', 'service_offers', 'business_verifications']
  LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO app_platform
      USING ((SELECT app.is_platform_admin()))', target || '_platform', target);
  END LOOP;
END
$$;
--> statement-breakpoint
CREATE POLICY media_assets_platform ON media_assets FOR SELECT TO app_platform
  USING (visibility = 'PUBLIC' AND (SELECT app.is_platform_admin()));
--> statement-breakpoint
-- El correo invitado solo se ve mientras la organización está sin aceptar.
CREATE POLICY membership_invitations_platform ON membership_invitations FOR SELECT TO app_platform
  USING ((SELECT app.is_platform_admin()) AND EXISTS (
    SELECT 1 FROM organizations o
    WHERE o.id = organization_id AND o.owner_accepted_at IS NULL));
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.is_assisted_org(uuid), app.require_platform_admin(),
  app.create_assisted_organization(text, text), app.invite_owner(uuid, text, text),
  app.set_listing_limit(uuid, integer, text), app.read_legal_info(uuid, text),
  app.save_legal_info(text, text, text, text, uuid, text), app.is_business_complete(uuid),
  app.submit_verification(uuid), app.take_verification(uuid),
  app.decide_verification(uuid, text, text, jsonb, text),
  app.review_listing(uuid, boolean, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.save_legal_info(text, text, text, text, uuid, text),
  app.submit_verification(uuid) TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.create_assisted_organization(text, text),
  app.invite_owner(uuid, text, text), app.set_listing_limit(uuid, integer, text),
  app.read_legal_info(uuid, text), app.take_verification(uuid),
  app.decide_verification(uuid, text, text, jsonb, text),
  app.review_listing(uuid, boolean, text) TO app_platform;
