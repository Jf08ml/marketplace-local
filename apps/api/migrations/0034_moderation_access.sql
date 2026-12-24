-- Reportes, suspensión y registro de moderación (S4-06).
CREATE TRIGGER reports_updated_at BEFORE UPDATE ON reports
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE moderation_actions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- La plataforma sabe que hay un reporte, no quién lo hizo.
GRANT SELECT (id, target_type, target_id, reason, details, status, assigned_to, resolved_at,
  created_at, updated_at) ON reports TO app_platform;
--> statement-breakpoint
GRANT SELECT ON moderation_actions TO app_platform;
--> statement-breakpoint
CREATE POLICY reports_platform ON reports FOR SELECT TO app_platform
  USING ((SELECT app.is_platform_admin()));
--> statement-breakpoint
CREATE POLICY moderation_actions_platform ON moderation_actions FOR SELECT TO app_platform
  USING ((SELECT app.is_platform_admin()));
--> statement-breakpoint
-- Con cuenta. Solo se reporta lo que cualquiera puede ver, así que no revela qué existe.
CREATE FUNCTION app.create_report(kind text, target_slug text, report_reason text,
  report_details text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.current_user_id();
  target uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = actor AND u.status = 'ACTIVE') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'ACCOUNT_REQUIRED';
  END IF;
  IF kind = 'LISTING' THEN
    SELECT l.id INTO target FROM pub.listings l WHERE l.slug = target_slug;
  ELSIF kind = 'BUSINESS' THEN
    SELECT b.id INTO target FROM pub.businesses b WHERE b.slug = target_slug;
  END IF;
  IF target IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'REPORT_TARGET_NOT_FOUND';
  END IF;
  INSERT INTO public.reports (reporter_user_id, target_type, target_id, reason, details)
  VALUES (actor, kind, target, report_reason, report_details)
  ON CONFLICT (reporter_user_id, target_type, target_id) WHERE status IN ('OPEN', 'IN_REVIEW')
  DO NOTHING;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'ALREADY_REPORTED';
  END IF;
END
$$;
--> statement-breakpoint
CREATE FUNCTION app.take_report(target uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.require_platform_admin();
BEGIN
  UPDATE public.reports r SET status = 'IN_REVIEW', assigned_to = actor
  WHERE r.id = target AND r.status = 'OPEN';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'REPORT_CHANGED';
  END IF;
  INSERT INTO public.audit_logs (actor_user_id, actor_type, action, target_type, target_id)
  VALUES (actor, 'PLATFORM', 'report.taken', 'report', target);
END
$$;
--> statement-breakpoint
-- Suspende o restaura y devuelve a quién avisar. Suspender cierra los reportes abiertos de lo mismo.
CREATE FUNCTION app.moderate(kind text, target uuid, new_action text, why text,
  source_report uuid DEFAULT NULL) RETURNS TABLE (email text, name text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.require_platform_admin();
  org uuid;
  visible text := CASE kind WHEN 'LISTING' THEN 'PUBLISHED' ELSE 'ACTIVE' END;
  previous text;
  next_status text;
  public_reason text;
  label text;
BEGIN
  IF coalesce(char_length(btrim(why)), 0) < 10 THEN
    RAISE EXCEPTION USING ERRCODE = 'MP400', MESSAGE = 'REASON_REQUIRED';
  END IF;
  IF new_action = 'SUSPEND' THEN
    previous := visible;
    next_status := 'SUSPENDED';
    public_reason := btrim(why);
  ELSIF new_action = 'RESTORE' THEN
    previous := 'SUSPENDED';
    next_status := visible;
  END IF;

  IF kind = 'LISTING' THEN
    SELECT l.organization_id INTO org FROM public.listings l WHERE l.id = target;
  ELSIF kind = 'BUSINESS' THEN
    SELECT b.organization_id INTO org FROM public.businesses b WHERE b.id = target;
  ELSIF kind = 'ORGANIZATION' THEN
    org := target;
  END IF;
  -- El mismo orden de bloqueo que al publicar y al verificar.
  PERFORM 1 FROM public.organizations o WHERE o.id = org FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'TARGET_NOT_FOUND';
  END IF;

  IF kind = 'LISTING' THEN
    UPDATE public.listings l SET status = next_status, status_reason = public_reason
    WHERE l.id = target AND l.status = previous RETURNING l.title INTO label;
  ELSIF kind = 'BUSINESS' THEN
    UPDATE public.businesses b SET status = next_status, status_reason = public_reason
    WHERE b.id = target AND b.status = previous RETURNING b.name INTO label;
  ELSE
    UPDATE public.organizations o SET status = next_status, updated_by = actor
    WHERE o.id = target AND o.status = previous RETURNING o.name INTO label;
  END IF;
  IF label IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'TARGET_CHANGED';
  END IF;

  -- Si cambió sus datos legales estando suspendido, nadie los ha comprobado todavía.
  IF kind = 'BUSINESS' AND new_action = 'RESTORE' THEN
    INSERT INTO public.business_verifications (organization_id, business_id, submitted_by)
    SELECT org, b.id, actor FROM public.businesses b
    WHERE b.id = target AND b.verified_at IS NULL AND NOT EXISTS (
      SELECT 1 FROM public.business_verifications v
      WHERE v.business_id = b.id AND v.status IN ('SUBMITTED', 'IN_REVIEW', 'NEEDS_INFO'));
  END IF;
  IF new_action = 'SUSPEND' THEN
    UPDATE public.reports r SET status = 'RESOLVED', resolved_at = now(),
      assigned_to = coalesce(r.assigned_to, actor)
    WHERE r.status IN ('OPEN', 'IN_REVIEW')
      AND (r.id = source_report OR (r.target_type = kind AND r.target_id = target));
  END IF;
  INSERT INTO public.moderation_actions
    (actor_user_id, report_id, target_type, target_id, action, reason, previous_status, new_status)
  VALUES (actor, source_report, kind, target, new_action, btrim(why), previous, next_status);
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
  VALUES (actor, 'PLATFORM', org, lower(kind) || '.status_changed', lower(kind), target,
    jsonb_build_object('from', previous, 'to', next_status, 'reason', btrim(why)));

  RETURN QUERY SELECT u.email, label
  FROM public.memberships m
  JOIN public.roles r ON r.id = m.role_id AND r.code = 'OWNER'
  JOIN public.users u ON u.id = m.user_id AND u.status = 'ACTIVE'
  WHERE m.organization_id = org AND m.status = 'ACTIVE';
END
$$;
--> statement-breakpoint
-- Sin acción se desestima; con acción, suspende la publicación reportada o su negocio.
CREATE FUNCTION app.decide_report(target uuid, suspend_kind text, why text)
RETURNS TABLE (email text, name text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.require_platform_admin();
  report record;
  suspended uuid;
BEGIN
  IF coalesce(char_length(btrim(why)), 0) < 10 THEN
    RAISE EXCEPTION USING ERRCODE = 'MP400', MESSAGE = 'REASON_REQUIRED';
  END IF;
  SELECT r.* INTO report FROM public.reports r WHERE r.id = target;
  -- La organización se bloquea antes que el reporte, como en app.moderate.
  PERFORM 1 FROM public.organizations o WHERE o.id = CASE report.target_type
    WHEN 'LISTING' THEN (
      SELECT l.organization_id FROM public.listings l WHERE l.id = report.target_id)
    ELSE (SELECT b.organization_id FROM public.businesses b WHERE b.id = report.target_id) END
  FOR UPDATE;
  PERFORM 1 FROM public.reports r WHERE r.id = target AND r.status = 'IN_REVIEW' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'REPORT_CHANGED';
  END IF;

  IF suspend_kind IS NULL THEN
    UPDATE public.reports SET status = 'DISMISSED', resolved_at = now() WHERE id = target;
    INSERT INTO public.audit_logs
      (actor_user_id, actor_type, action, target_type, target_id, changes)
    VALUES (actor, 'PLATFORM', 'report.dismissed', 'report', target,
      jsonb_build_object('reason', btrim(why)));
    RETURN;
  END IF;
  IF suspend_kind = report.target_type THEN
    suspended := report.target_id;
  ELSIF suspend_kind = 'BUSINESS' THEN
    SELECT l.business_id INTO suspended FROM public.listings l WHERE l.id = report.target_id;
  ELSE
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'TARGET_NOT_FOUND';
  END IF;
  RETURN QUERY SELECT m.email, m.name
  FROM app.moderate(suspend_kind, suspended, 'SUSPEND', why, target) m;
END
$$;
--> statement-breakpoint
-- Iguales a las de 0025, y además dejan la decisión en moderation_actions (RF-VER-05).
CREATE OR REPLACE FUNCTION app.decide_verification(target uuid, decision text, review_method text,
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
  INSERT INTO public.moderation_actions
    (actor_user_id, target_type, target_id, action, reason, previous_status, new_status)
  SELECT actor, 'BUSINESS', b.id, decision, review_message, business.status, b.status
  FROM public.businesses b WHERE b.id = business.id;
  RETURN QUERY SELECT u.email, business.name
  FROM public.memberships m
  JOIN public.roles r ON r.id = m.role_id AND r.code = 'OWNER'
  JOIN public.users u ON u.id = m.user_id AND u.status = 'ACTIVE'
  WHERE m.organization_id = org AND m.status = 'ACTIVE';
END
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.review_listing(target uuid, approve boolean, reason text) RETURNS void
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
  INSERT INTO public.moderation_actions
    (actor_user_id, target_type, target_id, action, reason, previous_status, new_status)
  VALUES (actor, 'LISTING', target, CASE WHEN approve THEN 'APPROVE' ELSE 'REJECT' END, reason,
    'PENDING_REVIEW', next_status);
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.create_report(text, text, text, text), app.take_report(uuid),
  app.moderate(text, uuid, text, text, uuid), app.decide_report(uuid, text, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.create_report(text, text, text, text) TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.take_report(uuid), app.moderate(text, uuid, text, text, uuid),
  app.decide_report(uuid, text, text) TO app_platform;
