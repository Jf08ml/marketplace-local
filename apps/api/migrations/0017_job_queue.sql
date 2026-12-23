-- Cola de tareas (S2-05). Corrige H-1: el worker ya no cambia ni lee la tabla. Solo puede tomar,
-- terminar o fallar una tarea con estas funciones, y ninguna devuelve a la cola una terminada.
DROP POLICY jobs_worker_read ON jobs;
--> statement-breakpoint
DROP POLICY jobs_worker_update ON jobs;
--> statement-breakpoint
REVOKE SELECT ON jobs FROM app_worker;
--> statement-breakpoint
REVOKE UPDATE (status, attempts, run_at, locked_at, locked_by) ON jobs FROM app_worker;
--> statement-breakpoint
ALTER TABLE job_failures ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT ON job_failures TO app_platform;
--> statement-breakpoint
CREATE POLICY job_failures_platform ON job_failures FOR SELECT TO app_platform
  USING ((SELECT app.is_platform_admin()));
--> statement-breakpoint
-- Interna: no se concede a ningún rol. La llaman las funciones que encolan cada recurso
-- (enqueue_media en S2-06, enqueue_import en S4-03), que antes comprueban a quién pertenece.
-- Repetir la clave devuelve la tarea que ya existe.
CREATE FUNCTION app.enqueue_job(
  job_type text, job_organization uuid, job_subject_type text, job_subject uuid,
  job_payload jsonb, job_key text
) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  job uuid;
BEGIN
  INSERT INTO public.jobs
    (type, organization_id, subject_type, subject_id, payload, idempotency_key)
  VALUES (job_type, job_organization, job_subject_type, job_subject, job_payload, job_key)
  ON CONFLICT (idempotency_key) DO NOTHING
  RETURNING id INTO job;
  IF job IS NULL THEN
    SELECT j.id INTO job FROM public.jobs j WHERE j.idempotency_key = job_key;
  END IF;
  RETURN job;
END
$$;
--> statement-breakpoint
-- Toma la siguiente tarea en cola de los tipos que el worker sabe procesar.
CREATE FUNCTION app.claim_job(worker text, types text[])
RETURNS TABLE (id uuid, type text, payload jsonb, attempt smallint)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
  UPDATE public.jobs j
  SET status = 'RUNNING', attempts = j.attempts + 1, locked_at = now(), locked_by = worker
  WHERE j.id = (
    SELECT q.id FROM public.jobs q
    WHERE q.status = 'QUEUED' AND q.run_at <= now() AND q.type = ANY (types)
    ORDER BY q.priority DESC, q.run_at
    FOR UPDATE SKIP LOCKED LIMIT 1)
  RETURNING j.id, j.type, j.payload, j.attempts
$$;
--> statement-breakpoint
-- Falso si la tarea ya no es de este worker o de este intento: otro la retomó.
CREATE FUNCTION app.complete_job(job uuid, worker text, job_attempt smallint) RETURNS boolean
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
  WITH done AS (
    UPDATE public.jobs j SET status = 'SUCCEEDED', locked_at = NULL, locked_by = NULL
    WHERE j.id = job AND j.status = 'RUNNING' AND j.locked_by = worker AND j.attempts = job_attempt
    RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM done)
$$;
--> statement-breakpoint
-- Interna: guarda el fallo y decide si reintenta (1, 5, 30 y 120 minutos) o termina en DEAD.
CREATE FUNCTION app.record_job_failure(
  job uuid, code text, message text, permanent boolean
) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  next_status text;
BEGIN
  INSERT INTO public.job_failures (job_id, attempt, error_code, error_message)
  SELECT j.id, j.attempts, left(code, 100), left(message, 500) FROM public.jobs j WHERE j.id = job;
  UPDATE public.jobs j
  SET status = CASE WHEN permanent OR j.attempts >= j.max_attempts THEN 'DEAD' ELSE 'QUEUED' END,
    run_at = now() + make_interval(mins => CASE j.attempts
      WHEN 1 THEN 1 WHEN 2 THEN 5 WHEN 3 THEN 30 ELSE 120 END),
    locked_at = NULL, locked_by = NULL
  WHERE j.id = job
  RETURNING j.status INTO next_status;
  RETURN next_status;
END
$$;
--> statement-breakpoint
-- Devuelve QUEUED o DEAD; nulo si la tarea ya no es de este worker o de este intento.
CREATE FUNCTION app.fail_job(
  job uuid, worker text, job_attempt smallint, code text, message text, permanent boolean
) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  PERFORM 1 FROM public.jobs j
  WHERE j.id = job AND j.status = 'RUNNING' AND j.locked_by = worker AND j.attempts = job_attempt
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  RETURN app.record_job_failure(job, code, message, permanent);
END
$$;
--> statement-breakpoint
-- Un worker que se cae deja su tarea en RUNNING. A los 10 minutos cuenta como intento fallido.
CREATE FUNCTION app.recover_stalled_jobs() RETURNS TABLE (id uuid, type text, status text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  stalled record;
BEGIN
  FOR stalled IN
    SELECT j.id, j.type FROM public.jobs j
    WHERE j.status = 'RUNNING' AND coalesce(j.locked_at, j.updated_at) < now() - interval '10 minutes'
    FOR UPDATE SKIP LOCKED
  LOOP
    id := stalled.id;
    type := stalled.type;
    status := app.record_job_failure(stalled.id, 'STALLED', NULL, false);
    RETURN NEXT;
  END LOOP;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.enqueue_job(text, uuid, text, uuid, jsonb, text),
  app.claim_job(text, text[]), app.complete_job(uuid, text, smallint),
  app.record_job_failure(uuid, text, text, boolean),
  app.fail_job(uuid, text, smallint, text, text, boolean), app.recover_stalled_jobs() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.claim_job(text, text[]), app.complete_job(uuid, text, smallint),
  app.fail_job(uuid, text, smallint, text, text, boolean), app.recover_stalled_jobs() TO app_worker;
