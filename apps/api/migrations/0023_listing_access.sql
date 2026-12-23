-- Publicaciones (S3-01). El worker, la plataforma y el público no reciben acceso todavía: se
-- concede con la tarea que lo use (S3-02, S3-03 y S3-04).
CREATE TRIGGER listings_updated_at BEFORE UPDATE ON listings
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER product_offers_updated_at BEFORE UPDATE ON product_offers
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER service_offers_updated_at BEFORE UPDATE ON service_offers
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
-- Escribir en lo que depende de una publicación. Sin tipo, sirve para cualquiera.
CREATE FUNCTION app.can_edit_listing(target uuid, required_type text DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT app.has_permission('listings.edit') AND EXISTS (
    SELECT 1 FROM public.listings l JOIN public.businesses b ON b.id = l.business_id
    WHERE l.id = target AND l.organization_id = app.current_org_id()
      AND l.status <> 'ARCHIVED' AND b.status <> 'ARCHIVED'
      AND (required_type IS NULL OR l.listing_type = required_type))
$$;
--> statement-breakpoint
CREATE FUNCTION app.can_add_listing(target_business uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT app.has_permission('listings.edit') AND EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = target_business AND b.organization_id = app.current_org_id()
      AND b.status <> 'ARCHIVED')
$$;
--> statement-breakpoint
-- Alerta al publicar (documento 05, F5): por ahora solo enlaces.
CREATE FUNCTION app.has_listing_alert(VARIADIC texts text[]) RETURNS boolean
LANGUAGE sql IMMUTABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT coalesce(array_to_string(texts, ' '), '') ~*
    '(https?:|\mwww\.|\m[a-z0-9-]+\.(com|co|net|org|info|shop|store|online|site|app|link|ly|me)\M)'
$$;
--> statement-breakpoint
-- Guardar una rechazada la devuelve a borrador. Editar el texto de una publicada con una alerta la
-- envía a revisión. Una pausada se comprueba al reanudarla.
CREATE FUNCTION app.review_listing_edit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF OLD.status = 'REJECTED' THEN
    NEW.status := 'DRAFT';
  ELSIF OLD.status = 'PUBLISHED'
    AND (NEW.title, NEW.description, NEW.brand, NEW.model_reference)
      IS DISTINCT FROM (OLD.title, OLD.description, OLD.brand, OLD.model_reference)
    AND app.has_listing_alert(NEW.title, NEW.description, NEW.brand, NEW.model_reference) THEN
    NEW.status := 'PENDING_REVIEW';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER listings_review_edit BEFORE UPDATE ON listings
  FOR EACH ROW WHEN (NEW.status = OLD.status) EXECUTE FUNCTION app.review_listing_edit();
--> statement-breakpoint
ALTER TABLE listings ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE listing_images ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE product_offers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE service_offers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT ON listings, listing_images, product_offers, service_offers TO app_user;
--> statement-breakpoint
-- Ni el estado, ni el tipo, ni el negocio, ni las fotos se cambian con SQL directo.
GRANT INSERT (organization_id, business_id, listing_type, category_id, external_ref, title, slug,
  description, brand, model_reference, created_by, updated_by) ON listings TO app_user;
--> statement-breakpoint
GRANT UPDATE (category_id, external_ref, title, description, brand, model_reference,
  last_confirmed_at, updated_by) ON listings TO app_user;
--> statement-breakpoint
GRANT INSERT (organization_id, listing_id, price_type, price_amount, unit, availability,
  availability_confirmed_at, created_by, updated_by) ON product_offers TO app_user;
--> statement-breakpoint
GRANT UPDATE (price_type, price_amount, unit, availability, availability_confirmed_at, updated_by)
  ON product_offers TO app_user;
--> statement-breakpoint
GRANT INSERT (organization_id, listing_id, service_type_id, pricing_model, price_amount,
  visit_fee_amount, created_by, updated_by) ON service_offers TO app_user;
--> statement-breakpoint
GRANT UPDATE (service_type_id, pricing_model, price_amount, visit_fee_amount, updated_by)
  ON service_offers TO app_user;
--> statement-breakpoint
CREATE POLICY listings_read ON listings FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id()));
--> statement-breakpoint
CREATE POLICY listing_images_read ON listing_images FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id()));
--> statement-breakpoint
CREATE POLICY product_offers_read ON product_offers FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id()));
--> statement-breakpoint
CREATE POLICY service_offers_read ON service_offers FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id()));
--> statement-breakpoint
CREATE POLICY listings_insert ON listings FOR INSERT TO app_user
  WITH CHECK (organization_id = (SELECT app.current_org_id())
    AND app.can_add_listing(business_id)
    AND created_by = (SELECT app.current_user_id())
    AND updated_by = (SELECT app.current_user_id()));
--> statement-breakpoint
CREATE POLICY listings_update ON listings FOR UPDATE TO app_user
  USING (app.can_edit_listing(id))
  WITH CHECK (organization_id = (SELECT app.current_org_id())
    AND updated_by = (SELECT app.current_user_id()));
--> statement-breakpoint
CREATE POLICY product_offers_insert ON product_offers FOR INSERT TO app_user
  WITH CHECK (app.can_edit_listing(listing_id, 'PRODUCT')
    AND created_by = (SELECT app.current_user_id())
    AND updated_by = (SELECT app.current_user_id()));
--> statement-breakpoint
CREATE POLICY product_offers_update ON product_offers FOR UPDATE TO app_user
  USING (app.can_edit_listing(listing_id))
  WITH CHECK (app.can_edit_listing(listing_id)
    AND updated_by = (SELECT app.current_user_id()));
--> statement-breakpoint
CREATE POLICY service_offers_insert ON service_offers FOR INSERT TO app_user
  WITH CHECK (app.can_edit_listing(listing_id, 'SERVICE')
    AND created_by = (SELECT app.current_user_id())
    AND updated_by = (SELECT app.current_user_id()));
--> statement-breakpoint
CREATE POLICY service_offers_update ON service_offers FOR UPDATE TO app_user
  USING (app.can_edit_listing(listing_id))
  WITH CHECK (app.can_edit_listing(listing_id)
    AND updated_by = (SELECT app.current_user_id()));
--> statement-breakpoint
-- Cuentan para el límite, en toda la organización. Las de un negocio archivado ya no se ven ni se
-- recuperan, así que no ocupan cupo.
CREATE FUNCTION app.count_listings(statuses text[]) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT count(*)::integer
  FROM public.listings l JOIN public.businesses b ON b.id = l.business_id
  WHERE l.organization_id = app.current_org_id() AND l.status = ANY (statuses)
    AND b.status <> 'ARCHIVED'
$$;
--> statement-breakpoint
-- Única vía para cambiar el estado desde el panel. Los propios de la plataforma llegan con S3-02.
CREATE FUNCTION app.transition_listing(target uuid, listing_action text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  actor uuid := app.current_user_id();
  organization record;
  listing record;
  business_status text;
  used integer;
  next_status text;
BEGIN
  -- El bloqueo de la organización ordena las publicaciones simultáneas: el límite no se rebasa.
  SELECT o.listing_limit, o.owner_accepted_at INTO organization
  FROM public.organizations o WHERE o.id = org FOR UPDATE;
  SELECT l.* INTO listing FROM public.listings l
  WHERE l.id = target AND l.organization_id = org FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'LISTING_NOT_FOUND';
  END IF;
  IF NOT app.has_permission('listings.publish') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'PUBLISH_FORBIDDEN';
  END IF;
  SELECT b.status INTO business_status FROM public.businesses b WHERE b.id = listing.business_id;
  IF business_status = 'ARCHIVED' THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'LISTING_ARCHIVED';
  END IF;

  IF listing_action = 'PAUSE' AND listing.status = 'PUBLISHED' THEN
    next_status := 'PAUSED';
  ELSIF listing_action = 'ARCHIVE'
    AND listing.status IN ('DRAFT', 'PUBLISHED', 'PAUSED', 'REJECTED') THEN
    next_status := 'ARCHIVED';
  ELSIF listing_action = 'PUBLISH' AND listing.status IN ('DRAFT', 'PAUSED') THEN
    IF organization.owner_accepted_at IS NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'OWNER_NOT_ACCEPTED';
    END IF;
    -- La categoría o el servicio pudieron desactivarse después de guardarla.
    IF NOT EXISTS (
      SELECT 1 FROM public.categories c LEFT JOIN public.categories p ON p.id = c.parent_id
      WHERE c.id = listing.category_id AND c.is_active AND (c.parent_id IS NULL OR p.is_active)
        AND listing.listing_type = ANY (c.allowed_listing_types)
    ) OR NOT (CASE listing.listing_type
      WHEN 'PRODUCT' THEN EXISTS (
        SELECT 1 FROM public.product_offers f WHERE f.listing_id = target)
      ELSE EXISTS (
        SELECT 1 FROM public.service_offers f
        JOIN public.service_types t ON t.id = f.service_type_id
        WHERE f.listing_id = target AND t.is_active AND t.category_id = listing.category_id)
      END) THEN
      RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'LISTING_INCOMPLETE';
    END IF;
    -- Una pausada ya ocupa cupo. Al reanudarla solo cuentan las demás visibles o en revisión, para
    -- que quien quedó por encima del límite pueda elegir cuáles conservar.
    used := app.count_listings(CASE listing.status
      WHEN 'DRAFT' THEN ARRAY['PUBLISHED', 'PENDING_REVIEW', 'PAUSED']
      ELSE ARRAY['PUBLISHED', 'PENDING_REVIEW'] END);
    IF used >= organization.listing_limit THEN
      RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'LISTING_LIMIT_REACHED';
    END IF;
    next_status := CASE WHEN business_status = 'ACTIVE' AND NOT app.has_listing_alert(
      listing.title, listing.description, listing.brand, listing.model_reference)
      THEN 'PUBLISHED' ELSE 'PENDING_REVIEW' END;
  ELSE
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'LISTING_STATUS_CONFLICT';
  END IF;

  UPDATE public.listings SET status = next_status, status_reason = NULL, updated_by = actor,
    published_at = CASE WHEN next_status = 'PUBLISHED' THEN coalesce(published_at, now())
      ELSE published_at END
  WHERE id = target;
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
  VALUES (actor, 'USER', org, 'listing.status_changed', 'listing', target,
    jsonb_build_object('from', listing.status, 'to', next_status));
END
$$;
--> statement-breakpoint
-- Cada propósito exige su permiso.
CREATE OR REPLACE FUNCTION app.create_media(media_purpose text, filename text)
RETURNS TABLE (id uuid, storage_key text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  required text := CASE media_purpose
    WHEN 'BUSINESS_LOGO' THEN 'business.manage' WHEN 'LISTING_IMAGE' THEN 'listings.edit' END;
BEGIN
  IF org IS NULL OR required IS NULL OR NOT app.has_permission(required) THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'MEDIA_FORBIDDEN';
  END IF;
  RETURN QUERY INSERT INTO public.media_assets AS m
    (organization_id, owner_user_id, purpose, storage_key, original_filename, visibility)
  VALUES (org, app.current_user_id(), media_purpose, 'uploads/' || gen_random_uuid(), filename,
    'PUBLIC')
  RETURNING m.id, m.storage_key;
END
$$;
--> statement-breakpoint
-- Reemplaza las fotos en el orden dado. Todos los archivos se actualizan a propósito, igual que en
-- set_business_logo: los que salen empiezan sus 24 horas y los nuevos no se borran a la vez.
CREATE FUNCTION app.set_listing_images(target uuid, media uuid[]) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  ready integer;
BEGIN
  PERFORM 1 FROM public.listings l WHERE l.id = target AND l.organization_id = org FOR UPDATE;
  IF NOT app.can_edit_listing(target) THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'LISTING_NOT_FOUND';
  END IF;
  IF cardinality(media) > 8 THEN
    RAISE EXCEPTION USING ERRCODE = 'MP400', MESSAGE = 'IMAGES_NOT_READY';
  END IF;
  -- Siempre en el mismo orden, para que dos cambios simultáneos no se bloqueen entre sí.
  PERFORM 1 FROM public.media_assets m
  WHERE m.id = ANY (media) OR m.id IN (
    SELECT i.media_id FROM public.listing_images i WHERE i.listing_id = target)
  ORDER BY m.id FOR UPDATE;
  UPDATE public.media_assets SET updated_at = now()
  WHERE id IN (SELECT i.media_id FROM public.listing_images i WHERE i.listing_id = target);
  DELETE FROM public.listing_images WHERE listing_id = target;
  UPDATE public.media_assets m SET updated_at = now()
  WHERE m.id = ANY (media) AND m.organization_id = org AND m.purpose = 'LISTING_IMAGE'
    AND m.status = 'READY'
    AND NOT EXISTS (SELECT 1 FROM public.listing_images i WHERE i.media_id = m.id);
  GET DIAGNOSTICS ready = ROW_COUNT;
  IF ready <> cardinality(media) THEN
    RAISE EXCEPTION USING ERRCODE = 'MP400', MESSAGE = 'IMAGES_NOT_READY';
  END IF;
  INSERT INTO public.listing_images (organization_id, listing_id, media_id, position)
  SELECT org, target, u.id, u.place - 1 FROM unnest(media) WITH ORDINALITY AS u (id, place);
  UPDATE public.listings SET updated_by = app.current_user_id() WHERE id = target;
END
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.take_expired_media() RETURNS TABLE (id uuid, storage_key text)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
  UPDATE public.media_assets m SET status = 'REJECTED'
  WHERE m.id IN (
    SELECT c.id FROM public.media_assets c
    WHERE c.updated_at < now() - interval '24 hours'
      AND NOT EXISTS (SELECT 1 FROM public.businesses b WHERE b.logo_media_id = c.id)
      AND NOT EXISTS (SELECT 1 FROM public.listing_images i WHERE i.media_id = c.id)
    ORDER BY c.updated_at LIMIT 50 FOR UPDATE OF c SKIP LOCKED)
  RETURNING m.id, m.storage_key
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.can_edit_listing(uuid, text), app.can_add_listing(uuid),
  app.has_listing_alert(text[]), app.review_listing_edit(), app.count_listings(text[]),
  app.transition_listing(uuid, text), app.set_listing_images(uuid, uuid[]) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.can_edit_listing(uuid, text), app.can_add_listing(uuid),
  app.count_listings(text[]), app.transition_listing(uuid, text),
  app.set_listing_images(uuid, uuid[]) TO app_user;
