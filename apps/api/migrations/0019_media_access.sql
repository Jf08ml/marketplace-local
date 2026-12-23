-- Archivos (S2-06). RLS protege la fila; el archivo está en el almacenamiento S3.
CREATE TRIGGER media_assets_updated_at BEFORE UPDATE ON media_assets
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
ALTER TABLE media_assets ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT ON media_assets TO app_user;
--> statement-breakpoint
-- De la organización activa, o propio si es de un consumidor.
CREATE POLICY media_assets_user_read ON media_assets FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id())
    OR (organization_id IS NULL AND owner_user_id = (SELECT app.account_user_id())));
--> statement-breakpoint
-- El worker solo ve el archivo de su tarea y solo puede cerrarlo una vez.
GRANT SELECT (id, purpose, status, storage_key),
  UPDATE (status, mime_type, size_bytes, width, height, variants) ON media_assets TO app_worker;
--> statement-breakpoint
CREATE POLICY media_assets_worker_read ON media_assets FOR SELECT TO app_worker
  USING (id = (SELECT app.worker_subject_id('MEDIA')));
--> statement-breakpoint
CREATE POLICY media_assets_worker_update ON media_assets FOR UPDATE TO app_worker
  USING (id = (SELECT app.worker_subject_id('MEDIA')) AND status = 'PROCESSING')
  WITH CHECK (id = (SELECT app.worker_subject_id('MEDIA')) AND status IN ('READY', 'REJECTED'));
--> statement-breakpoint
-- Registra una subida de la organización activa. Cada propósito exige su permiso.
CREATE FUNCTION app.create_media(media_purpose text, filename text)
RETURNS TABLE (id uuid, storage_key text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
BEGIN
  IF org IS NULL OR media_purpose IS DISTINCT FROM 'BUSINESS_LOGO'
    OR NOT app.has_permission('business.manage') THEN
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
-- Encola el procesamiento cuando el navegador terminó de subir. Repetirla no hace nada.
CREATE FUNCTION app.enqueue_media(target uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  current_status text;
BEGIN
  SELECT m.status INTO current_status FROM public.media_assets m
  WHERE m.id = target AND m.organization_id = org AND m.owner_user_id = app.current_user_id()
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'MEDIA_NOT_FOUND';
  END IF;
  IF current_status <> 'PENDING_UPLOAD' THEN
    RETURN;
  END IF;
  UPDATE public.media_assets SET status = 'PROCESSING' WHERE id = target;
  PERFORM app.enqueue_job('media.process', org, 'MEDIA', target, '{}', 'media:' || target);
END
$$;
--> statement-breakpoint
-- Asocia el logo, o lo quita si es nulo. Los dos archivos se actualizan a propósito: el anterior
-- empieza a contar sus 24 horas y el nuevo no puede borrarse a la vez (take_expired_media).
CREATE FUNCTION app.set_business_logo(target uuid, media uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  previous uuid;
BEGIN
  IF NOT app.can_edit_business(target) THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'BUSINESS_NOT_FOUND';
  END IF;
  SELECT b.logo_media_id INTO previous FROM public.businesses b WHERE b.id = target FOR UPDATE;
  IF media IS NOT NULL THEN
    UPDATE public.media_assets m SET updated_at = now()
    WHERE m.id = media AND m.organization_id = org AND m.purpose = 'BUSINESS_LOGO'
      AND m.status = 'READY';
    IF NOT FOUND THEN
      RAISE EXCEPTION USING ERRCODE = 'MP400', MESSAGE = 'LOGO_NOT_READY';
    END IF;
  END IF;
  UPDATE public.media_assets SET updated_at = now() WHERE id = previous;
  UPDATE public.businesses SET logo_media_id = media, updated_by = app.current_user_id()
  WHERE id = target;
END
$$;
--> statement-breakpoint
-- Archivos que nadie usa desde hace 24 horas. Quedan en REJECTED, así ya no pueden asociarse
-- mientras se borran; si el borrado falla, se repite a las 24 horas.
CREATE FUNCTION app.take_expired_media() RETURNS TABLE (id uuid, storage_key text)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
  UPDATE public.media_assets m SET status = 'REJECTED'
  WHERE m.id IN (
    SELECT c.id FROM public.media_assets c
    WHERE c.updated_at < now() - interval '24 hours'
      AND NOT EXISTS (SELECT 1 FROM public.businesses b WHERE b.logo_media_id = c.id)
    ORDER BY c.updated_at LIMIT 50 FOR UPDATE OF c SKIP LOCKED)
  RETURNING m.id, m.storage_key
$$;
--> statement-breakpoint
CREATE FUNCTION app.forget_media(target uuid) RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
  DELETE FROM public.media_assets m WHERE m.id = target AND m.status = 'REJECTED'
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.create_media(text, text), app.enqueue_media(uuid),
  app.set_business_logo(uuid, uuid), app.take_expired_media(), app.forget_media(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.create_media(text, text), app.enqueue_media(uuid),
  app.set_business_logo(uuid, uuid) TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.take_expired_media(), app.forget_media(uuid) TO app_worker;
