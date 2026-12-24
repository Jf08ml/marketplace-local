-- Importación (S4-03): subir, validar y ver antes de cambiar nada. Confirmar llega con S4-04.
CREATE TRIGGER import_jobs_updated_at BEFORE UPDATE ON import_jobs
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER import_job_rows_updated_at BEFORE UPDATE ON import_job_rows
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
ALTER TABLE import_jobs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE import_job_rows ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE import_errors ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- El panel solo lee; el worker no recibe ninguna tabla: usa las funciones de su tarea.
GRANT SELECT ON import_jobs, import_job_rows, import_errors TO app_user;
--> statement-breakpoint
CREATE POLICY import_jobs_read ON import_jobs FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id())
    AND (SELECT app.has_permission('imports.run')));
--> statement-breakpoint
CREATE POLICY import_job_rows_read ON import_job_rows FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id())
    AND (SELECT app.has_permission('imports.run')));
--> statement-breakpoint
CREATE POLICY import_errors_read ON import_errors FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id())
    AND (SELECT app.has_permission('imports.run')));
--> statement-breakpoint
-- Cada propósito exige su permiso. Un listado nunca es público.
CREATE OR REPLACE FUNCTION app.create_media(media_purpose text, filename text)
RETURNS TABLE (id uuid, storage_key text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  required text := CASE media_purpose
    WHEN 'BUSINESS_LOGO' THEN 'business.manage' WHEN 'LISTING_IMAGE' THEN 'listings.edit'
    WHEN 'IMPORT_FILE' THEN 'imports.run' END;
BEGIN
  IF org IS NULL OR required IS NULL OR NOT app.has_permission(required) THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'MEDIA_FORBIDDEN';
  END IF;
  RETURN QUERY INSERT INTO public.media_assets AS m
    (organization_id, owner_user_id, purpose, storage_key, original_filename, visibility)
  VALUES (org, app.current_user_id(), media_purpose, 'uploads/' || gen_random_uuid(), filename,
    CASE media_purpose WHEN 'IMPORT_FILE' THEN 'PRIVATE' ELSE 'PUBLIC' END)
  RETURNING m.id, m.storage_key;
END
$$;
--> statement-breakpoint
-- Un listado no pasa por el procesamiento de imágenes: lo encola create_import.
CREATE OR REPLACE FUNCTION app.enqueue_media(target uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  current_status text;
BEGIN
  SELECT m.status INTO current_status FROM public.media_assets m
  WHERE m.id = target AND m.organization_id = org AND m.owner_user_id = app.current_user_id()
    AND m.purpose <> 'IMPORT_FILE'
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
-- Registra la importación de un archivo ya subido y encola su validación.
CREATE FUNCTION app.create_import(target_business uuid, media uuid) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  actor uuid := app.current_user_id();
  file_name text;
  created uuid;
BEGIN
  IF org IS NULL OR NOT app.has_permission('imports.run') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'IMPORT_FORBIDDEN';
  END IF;
  PERFORM 1 FROM public.businesses b
  WHERE b.id = target_business AND b.organization_id = org AND b.status <> 'ARCHIVED' FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP400', MESSAGE = 'BUSINESS_NOT_FOUND';
  END IF;
  UPDATE public.media_assets m SET status = 'PROCESSING'
  WHERE m.id = media AND m.organization_id = org AND m.owner_user_id = actor
    AND m.purpose = 'IMPORT_FILE' AND m.status = 'PENDING_UPLOAD'
  RETURNING m.original_filename INTO file_name;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP400', MESSAGE = 'FILE_NOT_READY';
  END IF;
  INSERT INTO public.import_jobs
    (organization_id, business_id, media_id, file_name, created_by, updated_by)
  VALUES (org, target_business, media, file_name, actor, actor) RETURNING id INTO created;
  PERFORM app.enqueue_job('imports.validate', org, 'IMPORT', created, '{}',
    'import-validate:' || created);
  RETURN created;
END
$$;
--> statement-breakpoint
CREATE FUNCTION app.cancel_import(target uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  current_status text;
BEGIN
  SELECT i.status INTO current_status FROM public.import_jobs i
  WHERE i.id = target AND i.organization_id = app.current_org_id()
    AND app.has_permission('imports.run') FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'IMPORT_NOT_FOUND';
  END IF;
  IF current_status <> 'READY' THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'IMPORT_STATUS_CONFLICT';
  END IF;
  UPDATE public.import_jobs SET status = 'CANCELLED', finished_at = now(),
    updated_by = app.current_user_id()
  WHERE id = target;
END
$$;
--> statement-breakpoint
-- Solo advierte de posibles duplicados; no identifica (documento 03, §11). Se calcula al comparar,
-- así no puede quedar desactualizada en las publicaciones.
CREATE FUNCTION app.content_fingerprint(title text, brand text, model text, unit text)
RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  SELECT encode(sha256(convert_to(concat_ws('|', app.normalize_search(title),
    app.normalize_search(brand), app.normalize_search(model), unit), 'UTF8')), 'hex')
$$;
--> statement-breakpoint
-- Marca el inicio y entrega al worker lo que necesita de su importación. Repetirla no daña nada.
CREATE FUNCTION app.start_import() RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  target uuid := app.worker_subject_id('IMPORT');
  item record;
BEGIN
  UPDATE public.import_jobs SET status = 'VALIDATING' WHERE id = target AND status = 'UPLOADED';
  SELECT i.status, m.storage_key INTO item
  FROM public.import_jobs i LEFT JOIN public.media_assets m ON m.id = i.media_id
  WHERE i.id = target;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object('pending', item.status = 'VALIDATING', 'storageKey', item.storage_key,
    'categories', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug)), '[]')
      FROM public.categories c LEFT JOIN public.categories p ON p.id = c.parent_id
      WHERE c.is_active AND (c.parent_id IS NULL OR p.is_active)
        AND 'PRODUCT' = ANY (c.allowed_listing_types)));
END
$$;
--> statement-breakpoint
-- Compara las filas con las publicaciones del negocio: por código, que identifica, y por huella.
CREATE FUNCTION app.match_import_rows(items jsonb)
RETURNS TABLE (row_number integer, fingerprint text, listing_id uuid, listing_type text,
  listing_status text, similar_any boolean, similar_without_code boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  WITH target AS (
    SELECT i.business_id FROM public.import_jobs i WHERE i.id = app.worker_subject_id('IMPORT')
  ), catalog AS MATERIALIZED (
    SELECT app.content_fingerprint(l.title, l.brand, l.model_reference, p.unit) AS fingerprint,
      bool_or(l.external_ref IS NULL) AS without_code
    FROM target JOIN public.listings l ON l.business_id = target.business_id
    JOIN public.product_offers p ON p.listing_id = l.id
    GROUP BY 1
  ), incoming AS MATERIALIZED (
    SELECT r."rowNumber" AS row_number, r."externalRef" AS external_ref,
      CASE WHEN r.title IS NOT NULL THEN
        app.content_fingerprint(r.title, r.brand, r."modelReference", r.unit) END AS fingerprint
    FROM jsonb_to_recordset(items) AS r ("rowNumber" integer, "externalRef" text, title text,
      brand text, "modelReference" text, unit text)
  )
  SELECT n.row_number, n.fingerprint, l.id, l.listing_type, l.status,
    c.fingerprint IS NOT NULL, coalesce(c.without_code, false)
  FROM target CROSS JOIN incoming n
  LEFT JOIN public.listings l ON l.business_id = target.business_id
    AND l.external_ref IS NOT NULL AND upper(btrim(l.external_ref)) = upper(btrim(n.external_ref))
  LEFT JOIN catalog c ON c.fingerprint = n.fingerprint
$$;
--> statement-breakpoint
-- Guarda el resultado completo en una sola transacción. Un reintento posterior no hace nada.
CREATE FUNCTION app.finish_import(result jsonb) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  target uuid := app.worker_subject_id('IMPORT');
  item record;
  failure text := result ->> 'failureCode';
BEGIN
  SELECT i.organization_id, i.media_id INTO item FROM public.import_jobs i
  WHERE i.id = target AND i.status = 'VALIDATING' FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  INSERT INTO public.import_job_rows (organization_id, import_job_id, row_number, raw_data,
    normalized_data, external_ref, content_fingerprint, status, operation, skip_reason, listing_id)
  SELECT item.organization_id, target, r."rowNumber", r.raw, r.data, r."externalRef", r.fingerprint,
    CASE WHEN jsonb_array_length(r.errors) = 0 THEN 'VALID' ELSE 'INVALID' END,
    r.operation, r."skipReason", r."listingId"
  FROM jsonb_to_recordset(result -> 'rows') AS r ("rowNumber" integer, raw jsonb, data jsonb,
    "externalRef" text, fingerprint text, errors jsonb, operation text, "skipReason" text,
    "listingId" uuid);
  INSERT INTO public.import_errors
    (organization_id, import_job_id, import_job_row_id, column_name, code, message, received_value)
  SELECT item.organization_id, target, s.id, e."column", e.code, e.message, e.value
  FROM jsonb_to_recordset(result -> 'rows') AS r ("rowNumber" integer, errors jsonb)
  CROSS JOIN LATERAL jsonb_to_recordset(r.errors)
    AS e ("column" text, code text, message text, value text)
  JOIN public.import_job_rows s ON s.import_job_id = target AND s.row_number = r."rowNumber"
  UNION ALL
  SELECT item.organization_id, target, NULL, e."column", e.code, e.message, NULL
  FROM jsonb_to_recordset(result -> 'notices') AS e ("column" text, code text, message text);
  UPDATE public.import_jobs i SET
    status = CASE WHEN failure IS NULL THEN 'READY' ELSE 'FAILED' END, failure_code = failure,
    finished_at = CASE WHEN failure IS NOT NULL THEN now() END,
    format = result ->> 'format', file_sha256 = result ->> 'sha256',
    column_mapping = result -> 'columns', ignored_columns = result -> 'ignoredColumns',
    (total_rows, valid_rows, invalid_rows) = (
      SELECT count(*), count(*) FILTER (WHERE r.status = 'VALID'),
        count(*) FILTER (WHERE r.status = 'INVALID')
      FROM public.import_job_rows r WHERE r.import_job_id = target)
  WHERE i.id = target;
  -- El archivo se borra enseguida y su registro, a las 24 horas (take_expired_media).
  UPDATE public.media_assets SET status = 'REJECTED' WHERE id = item.media_id;
END
$$;
--> statement-breakpoint
-- Cancela las vistas previas olvidadas, cierra las que agotaron sus reintentos y borra el contenido
-- de los archivos a los 90 días. Queda el registro de la importación con sus totales.
CREATE FUNCTION app.clean_imports() RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
  UPDATE public.import_jobs SET status = 'CANCELLED', finished_at = now(), updated_by = NULL
  WHERE status = 'READY' AND updated_at < now() - interval '7 days';
  UPDATE public.import_jobs i
  SET status = 'FAILED', failure_code = 'PROCESSING_FAILED', finished_at = now()
  WHERE i.status IN ('UPLOADED', 'VALIDATING') AND EXISTS (
    SELECT 1 FROM public.jobs j
    WHERE j.idempotency_key = 'import-validate:' || i.id AND j.status = 'DEAD');
  DELETE FROM public.import_errors e USING public.import_jobs i
  WHERE i.id = e.import_job_id AND i.finished_at < now() - interval '90 days';
  DELETE FROM public.import_job_rows r USING public.import_jobs i
  WHERE i.id = r.import_job_id AND i.finished_at < now() - interval '90 days';
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.create_import(uuid, uuid), app.cancel_import(uuid),
  app.content_fingerprint(text, text, text, text), app.start_import(),
  app.match_import_rows(jsonb), app.finish_import(jsonb), app.clean_imports() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.create_import(uuid, uuid), app.cancel_import(uuid) TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.start_import(), app.match_import_rows(jsonb),
  app.finish_import(jsonb), app.clean_imports() TO app_worker;
