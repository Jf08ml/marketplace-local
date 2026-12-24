-- Confirmar e importar (S4-04). El worker solo avanza la importación de su tarea.
CREATE FUNCTION app.confirm_import(target uuid, publish boolean, duplicates text) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  actor uuid := app.current_user_id();
  item record;
BEGIN
  SELECT i.status, i.business_id INTO item FROM public.import_jobs i
  WHERE i.id = target AND i.organization_id = org AND app.has_permission('imports.run') FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'IMPORT_NOT_FOUND';
  END IF;
  IF item.status <> 'READY' THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'IMPORT_STATUS_CONFLICT';
  END IF;
  IF publish AND NOT app.has_permission('listings.publish') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'PUBLISH_FORBIDDEN';
  END IF;
  IF publish AND NOT EXISTS (
    SELECT 1 FROM public.organizations o WHERE o.id = org AND o.owner_accepted_at IS NOT NULL) THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'OWNER_NOT_ACCEPTED';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.businesses b WHERE b.id = item.business_id AND b.status <> 'ARCHIVED') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'BUSINESS_ARCHIVED';
  END IF;
  -- Si dos se confirman a la vez, el índice único deja pasar una sola.
  UPDATE public.import_jobs SET status = 'IMPORTING', publish_on_import = publish,
    unidentified_policy = duplicates, confirmed_by = actor, confirmed_at = now(), updated_by = actor
  WHERE id = target;
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
  VALUES (actor, 'USER', org, 'import.confirmed', 'import', target,
    jsonb_build_object('publish', publish, 'duplicates', duplicates));
  PERFORM app.enqueue_job('imports.run', org, 'IMPORT', target, '{}', 'import-run:' || target);
END
$$;
--> statement-breakpoint
-- Crea o actualiza una fila. Devuelve la publicación; quien la llama atrapa los errores.
CREATE FUNCTION app.save_import_row(org uuid, business uuid, actor uuid, existing uuid,
  code text, item jsonb) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  saved uuid := existing;
  kind text := item ->> 'priceType';
  price numeric := (item ->> 'priceAmount')::numeric;
  stock text := item ->> 'availability';
BEGIN
  IF existing IS NULL THEN
    INSERT INTO public.listings (organization_id, business_id, listing_type, category_id,
      external_ref, title, slug, description, brand, model_reference, created_by, updated_by)
    VALUES (org, business, 'PRODUCT', (item ->> 'categoryId')::uuid, code, item ->> 'title',
      concat_ws('-', coalesce(nullif(btrim(left(regexp_replace(
        lower(public.unaccent('public.unaccent', item ->> 'title')), '[^a-z0-9]+', '-', 'g'), 60),
        '-'), ''), 'publicacion'), left(replace(gen_random_uuid()::text, '-', ''), 8)),
      item ->> 'description', item ->> 'brand', item ->> 'modelReference', actor, actor)
    RETURNING id INTO saved;
    INSERT INTO public.product_offers (organization_id, listing_id, price_type, price_amount, unit,
      availability, availability_confirmed_at, created_by, updated_by)
    VALUES (org, saved,
      coalesce(kind, CASE WHEN price IS NULL THEN 'ON_REQUEST' ELSE 'FIXED' END), price,
      coalesce(item ->> 'unit', 'UNIT'), coalesce(stock, 'UNKNOWN'),
      CASE WHEN stock <> 'UNKNOWN' THEN now() END, actor, actor);
    RETURN saved;
  END IF;
  -- Una celda vacía no borra lo que ya existe. Solo informar la oferta la confirma.
  IF num_nonnulls(kind, price, stock, item ->> 'unit') > 0 THEN
    UPDATE public.product_offers o SET
      price_type = coalesce(kind, CASE WHEN price IS NULL OR o.price_type <> 'ON_REQUEST'
        THEN o.price_type ELSE 'FIXED' END),
      price_amount = CASE WHEN kind = 'ON_REQUEST' THEN NULL ELSE coalesce(price, o.price_amount) END,
      unit = coalesce(item ->> 'unit', o.unit), availability = coalesce(stock, o.availability),
      availability_confirmed_at = CASE WHEN stock IS NULL THEN o.availability_confirmed_at
        WHEN stock <> 'UNKNOWN' THEN now() END,
      updated_by = actor
    WHERE o.listing_id = existing;
  END IF;
  UPDATE public.listings l SET
    title = coalesce(item ->> 'title', l.title),
    description = coalesce(item ->> 'description', l.description),
    category_id = coalesce((item ->> 'categoryId')::uuid, l.category_id),
    brand = coalesce(item ->> 'brand', l.brand),
    model_reference = coalesce(item ->> 'modelReference', l.model_reference),
    last_confirmed_at = CASE WHEN num_nonnulls(kind, price, stock) > 0 THEN now()
      ELSE l.last_confirmed_at END,
    updated_by = actor
  WHERE l.id = existing;
  RETURN existing;
END
$$;
--> statement-breakpoint
-- Importa hasta 100 filas en una transacción y dice si quedan más. Crear la publicación y marcar su
-- fila ocurren juntos: un reintento sigue con las pendientes y ninguna fila crea dos publicaciones.
CREATE FUNCTION app.import_block() RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  target uuid := app.worker_subject_id('IMPORT');
  job record;
  item record;
  found_id uuid;
  found_status text;
  found_type text;
  known text[];
  known_without_code text[];
  problem text;
  saved uuid;
  reason text;
  limit_reached boolean := false;
  done integer := 0;
  total integer := 0;
  failure text;
BEGIN
  -- El bloqueo ordena a dos workers que tomen la misma tarea.
  SELECT i.* INTO job FROM public.import_jobs i
  WHERE i.id = target AND i.status = 'IMPORTING' FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  -- Con la identidad de quien confirmó: si perdió el permiso, la importación se detiene.
  PERFORM set_config('app.user_id', job.confirmed_by::text, true),
    set_config('app.org_id', job.organization_id::text, true);
  PERFORM 1 FROM public.organizations o WHERE o.id = job.organization_id FOR UPDATE;
  IF NOT app.has_permission('imports.run') OR app.current_org_id() IS NULL THEN
    failure := 'PERMISSION_LOST';
  ELSE
    PERFORM 1 FROM public.businesses b
    WHERE b.id = job.business_id AND b.status <> 'ARCHIVED' FOR SHARE;
    IF NOT FOUND THEN
      failure := 'BUSINESS_ARCHIVED';
    END IF;
  END IF;
  IF failure IS NOT NULL THEN
    UPDATE public.import_jobs SET status = 'FAILED', failure_code = failure, finished_at = now()
    WHERE id = target;
    PERFORM set_config('app.user_id', '', true), set_config('app.org_id', '', true);
    RETURN false;
  END IF;

  -- El catálogo pudo cambiar después de la vista previa: se compara de nuevo.
  SELECT coalesce(array_agg(c.fingerprint), '{}'),
    coalesce(array_agg(c.fingerprint) FILTER (WHERE c.external_ref IS NULL), '{}')
  INTO known, known_without_code
  FROM (
    SELECT l.external_ref,
      app.content_fingerprint(l.title, l.brand, l.model_reference, p.unit) AS fingerprint
    FROM public.listings l JOIN public.product_offers p ON p.listing_id = l.id
    WHERE l.business_id = job.business_id) c;

  FOR item IN
    SELECT r.* FROM public.import_job_rows r
    WHERE r.import_job_id = target AND r.status = 'VALID' ORDER BY r.row_number LIMIT 100
  LOOP
    total := total + 1;
    problem := NULL;
    saved := NULL;
    found_id := NULL;
    found_status := NULL;
    found_type := NULL;
    IF item.external_ref IS NOT NULL THEN
      SELECT l.id, l.status, l.listing_type INTO found_id, found_status, found_type FROM public.listings l
      WHERE l.business_id = job.business_id AND l.external_ref IS NOT NULL
        AND upper(btrim(l.external_ref)) = upper(btrim(item.external_ref)) FOR UPDATE;
    END IF;

    IF found_status = 'ARCHIVED' THEN
      UPDATE public.import_job_rows SET status = 'SKIPPED', operation = NULL, listing_id = NULL,
        skip_reason = 'ARCHIVED_LISTING' WHERE id = item.id;
      CONTINUE;
    ELSIF found_id IS NULL AND job.unidentified_policy <> 'CREATE_ALL'
      AND item.content_fingerprint = ANY (
        CASE WHEN item.external_ref IS NULL THEN known ELSE known_without_code END) THEN
      UPDATE public.import_job_rows SET status = 'SKIPPED', operation = NULL, listing_id = NULL,
        skip_reason = 'POSSIBLE_DUPLICATE' WHERE id = item.id;
      CONTINUE;
    END IF;

    IF found_type = 'SERVICE' THEN
      problem := 'El código ahora es de un servicio. Aquí solo se importan productos.';
    ELSIF found_id IS NULL AND (item.normalized_data ->> 'title' IS NULL
      OR item.normalized_data ->> 'categoryId' IS NULL) THEN
      problem := 'La publicación con ese código ya no existe. Para crearla faltan nombre y categoría.';
    ELSIF item.normalized_data ->> 'categoryId' IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.categories c LEFT JOIN public.categories p ON p.id = c.parent_id
      WHERE c.id = (item.normalized_data ->> 'categoryId')::uuid AND c.is_active
        AND (c.parent_id IS NULL OR p.is_active) AND 'PRODUCT' = ANY (c.allowed_listing_types)) THEN
      problem := 'La categoría ya no está disponible.';
    ELSE
      BEGIN
        saved := app.save_import_row(job.organization_id, job.business_id, job.confirmed_by,
          found_id, item.external_ref, item.normalized_data);
      EXCEPTION WHEN integrity_constraint_violation THEN
        -- Por ejemplo, alguien usó el mismo código al mismo tiempo.
        problem := 'No se pudo guardar. Revisa la fila y vuelve a importarla.';
      END;
    END IF;
    IF problem IS NOT NULL THEN
      UPDATE public.import_job_rows SET status = 'FAILED', operation = NULL, skip_reason = NULL,
        listing_id = NULL WHERE id = item.id;
      INSERT INTO public.import_errors
        (organization_id, import_job_id, import_job_row_id, code, message)
      VALUES (job.organization_id, target, item.id, 'ROW_FAILED', problem);
      CONTINUE;
    END IF;

    done := done + 1;
    UPDATE public.import_job_rows SET status = 'IMPORTED', skip_reason = NULL, listing_id = saved,
      operation = CASE WHEN found_id IS NULL THEN 'CREATE' ELSE 'UPDATE' END
    WHERE id = item.id;
    IF found_id IS NOT NULL THEN
      CONTINUE;
    END IF;
    known := known || item.content_fingerprint;
    IF item.external_ref IS NULL THEN
      known_without_code := known_without_code || item.content_fingerprint;
    END IF;
    IF job.publish_on_import THEN
      reason := CASE WHEN limit_reached THEN 'LISTING_LIMIT_REACHED' END;
      IF reason IS NULL THEN
        BEGIN
          PERFORM app.transition_listing(saved, 'PUBLISH');
        EXCEPTION WHEN SQLSTATE 'MP403' OR SQLSTATE 'MP409' THEN
          reason := SQLERRM;
          limit_reached := reason = 'LISTING_LIMIT_REACHED';
        END;
      END IF;
      IF reason IS NOT NULL THEN
        INSERT INTO public.import_errors
          (organization_id, import_job_id, import_job_row_id, code, message)
        VALUES (job.organization_id, target, item.id, 'NOT_PUBLISHED',
          CASE reason WHEN 'LISTING_LIMIT_REACHED'
            THEN 'Quedó como borrador: tu organización llegó a su límite de publicaciones.'
            ELSE 'Quedó como borrador: no se pudo publicar.' END);
      END IF;
    END IF;
  END LOOP;

  UPDATE public.import_jobs SET imported_rows = imported_rows + done WHERE id = target;
  IF total < 100 THEN
    UPDATE public.import_jobs i SET finished_at = now(),
      status = CASE WHEN i.invalid_rows > 0 OR EXISTS (
        SELECT 1 FROM public.import_job_rows r
        WHERE r.import_job_id = target AND r.status = 'FAILED')
        THEN 'COMPLETED_WITH_ERRORS' ELSE 'COMPLETED' END
    WHERE i.id = target;
    INSERT INTO public.audit_logs
      (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
    SELECT i.confirmed_by, 'USER', i.organization_id, 'import.finished', 'import', target,
      jsonb_build_object('status', i.status, 'imported', i.imported_rows, 'total', i.total_rows)
    FROM public.import_jobs i WHERE i.id = target;
  END IF;
  -- El worker no conserva la identidad de la persona.
  PERFORM set_config('app.user_id', '', true), set_config('app.org_id', '', true);
  RETURN total = 100;
END
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.clean_imports() RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
  UPDATE public.import_jobs SET status = 'CANCELLED', finished_at = now(), updated_by = NULL
  WHERE status = 'READY' AND updated_at < now() - interval '7 days';
  -- Lo ya importado se conserva.
  UPDATE public.import_jobs i
  SET status = 'FAILED', failure_code = 'PROCESSING_FAILED', finished_at = now()
  WHERE i.status IN ('UPLOADED', 'VALIDATING', 'IMPORTING') AND EXISTS (
    SELECT 1 FROM public.jobs j
    WHERE j.idempotency_key = CASE i.status WHEN 'IMPORTING' THEN 'import-run:'
      ELSE 'import-validate:' END || i.id AND j.status = 'DEAD');
  DELETE FROM public.import_errors e USING public.import_jobs i
  WHERE i.id = e.import_job_id AND i.finished_at < now() - interval '90 days';
  DELETE FROM public.import_job_rows r USING public.import_jobs i
  WHERE i.id = r.import_job_id AND i.finished_at < now() - interval '90 days';
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.confirm_import(uuid, boolean, text),
  app.save_import_row(uuid, uuid, uuid, uuid, text, jsonb), app.import_block() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.confirm_import(uuid, boolean, text) TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.import_block() TO app_worker;
