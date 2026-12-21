-- Contexto de la transacción. Lo fija DatabaseService; vacío equivale a ausente.
CREATE FUNCTION app.context_id(name text) RETURNS uuid
LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
  SELECT nullif(current_setting('app.' || name, true), '')::uuid
$$;
--> statement-breakpoint
CREATE FUNCTION app.current_user_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT u.id FROM public.users u
  WHERE u.id = app.context_id('user_id') AND u.status = 'ACTIVE'
$$;
--> statement-breakpoint
-- Contexto de cuenta: solo cuando no hay una organización elegida.
CREATE FUNCTION app.account_user_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT app.current_user_id() WHERE app.context_id('org_id') IS NULL
$$;
--> statement-breakpoint
-- Contexto de panel: la base de datos comprueba la membresía, no confía en el valor recibido.
CREATE FUNCTION app.current_org_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT m.organization_id
  FROM public.memberships m
  JOIN public.organizations o ON o.id = m.organization_id
  WHERE m.user_id = app.current_user_id()
    AND m.organization_id = app.context_id('org_id')
    AND m.status = 'ACTIVE' AND o.status = 'ACTIVE'
$$;
--> statement-breakpoint
CREATE FUNCTION app.has_permission(permission_code text) RETURNS boolean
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
  )
$$;
--> statement-breakpoint
CREATE FUNCTION app.is_own_organization(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.memberships m
    WHERE m.organization_id = target
      AND m.user_id = app.account_user_id()
      AND m.status = 'ACTIVE'
  )
$$;
--> statement-breakpoint
CREATE FUNCTION app.is_platform_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.platform_admins a
    WHERE a.user_id = app.current_user_id() AND a.revoked_at IS NULL
  )
$$;
--> statement-breakpoint
-- Alcance del worker: sale de la tarea en ejecución, no de un parámetro.
CREATE FUNCTION app.worker_org_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT j.organization_id FROM public.jobs j
  WHERE j.id = app.context_id('job_id') AND j.status = 'RUNNING'
$$;
--> statement-breakpoint
CREATE FUNCTION app.worker_subject_id(expected_type text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT j.subject_id FROM public.jobs j
  WHERE j.id = app.context_id('job_id') AND j.status = 'RUNNING'
    AND j.subject_type = expected_type
$$;
--> statement-breakpoint
CREATE FUNCTION app.set_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER user_profiles_updated_at BEFORE UPDATE ON user_profiles
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER organizations_updated_at BEFORE UPDATE ON organizations
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER memberships_updated_at BEFORE UPDATE ON memberships
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER jobs_updated_at BEFORE UPDATE ON jobs
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.context_id(text) TO app_user, app_platform, app_worker;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.current_user_id(), app.account_user_id(), app.current_org_id(),
  app.has_permission(text), app.is_own_organization(uuid) TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.is_platform_admin() TO app_platform;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.worker_org_id(), app.worker_subject_id(text) TO app_worker;
--> statement-breakpoint
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE platform_admins ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Panel y cuenta (app_user)
GRANT SELECT ON users, user_profiles, organizations, memberships,
  roles, permissions, role_permissions TO app_user;
--> statement-breakpoint
GRANT UPDATE (full_name, phone) ON user_profiles TO app_user;
--> statement-breakpoint
CREATE POLICY users_self ON users FOR SELECT TO app_user
  USING (id = (SELECT app.current_user_id()));
--> statement-breakpoint
CREATE POLICY user_profiles_self ON user_profiles FOR SELECT TO app_user
  USING (user_id = (SELECT app.current_user_id()));
--> statement-breakpoint
CREATE POLICY user_profiles_self_update ON user_profiles FOR UPDATE TO app_user
  USING (user_id = (SELECT app.current_user_id()))
  WITH CHECK (user_id = (SELECT app.current_user_id()));
--> statement-breakpoint
CREATE POLICY organizations_member ON organizations FOR SELECT TO app_user
  USING (id = (SELECT app.current_org_id()) OR app.is_own_organization(id));
--> statement-breakpoint
CREATE POLICY memberships_member ON memberships FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id())
    OR user_id = (SELECT app.account_user_id()));
--> statement-breakpoint
CREATE POLICY roles_read ON roles FOR SELECT TO app_user, app_platform USING (true);
--> statement-breakpoint
CREATE POLICY permissions_read ON permissions FOR SELECT TO app_user, app_platform USING (true);
--> statement-breakpoint
CREATE POLICY role_permissions_read ON role_permissions FOR SELECT TO app_user, app_platform USING (true);
--> statement-breakpoint
-- Plataforma: sin correos ni perfiles; esos datos se leerán con función y motivo.
GRANT SELECT ON organizations, memberships, roles, permissions, role_permissions,
  jobs, audit_logs TO app_platform;
--> statement-breakpoint
GRANT SELECT (id, status, created_at) ON users TO app_platform;
--> statement-breakpoint
CREATE POLICY users_platform ON users FOR SELECT TO app_platform
  USING ((SELECT app.is_platform_admin()));
--> statement-breakpoint
CREATE POLICY organizations_platform ON organizations FOR SELECT TO app_platform
  USING ((SELECT app.is_platform_admin()));
--> statement-breakpoint
CREATE POLICY memberships_platform ON memberships FOR SELECT TO app_platform
  USING ((SELECT app.is_platform_admin()));
--> statement-breakpoint
CREATE POLICY jobs_platform ON jobs FOR SELECT TO app_platform
  USING ((SELECT app.is_platform_admin()));
--> statement-breakpoint
CREATE POLICY audit_logs_platform ON audit_logs FOR SELECT TO app_platform
  USING ((SELECT app.is_platform_admin()));
--> statement-breakpoint
-- Worker: ve la cola, pero no puede cambiar el alcance de una tarea.
GRANT SELECT ON jobs TO app_worker;
--> statement-breakpoint
GRANT UPDATE (status, attempts, run_at, locked_at, locked_by) ON jobs TO app_worker;
--> statement-breakpoint
CREATE POLICY jobs_worker_read ON jobs FOR SELECT TO app_worker USING (true);
--> statement-breakpoint
CREATE POLICY jobs_worker_update ON jobs FOR UPDATE TO app_worker USING (true) WITH CHECK (true);
--> statement-breakpoint
INSERT INTO roles (code, name) VALUES
  ('OWNER', 'Propietario'), ('ADMIN', 'Administrador'), ('EMPLOYEE', 'Empleado');
--> statement-breakpoint
INSERT INTO permissions (code, description) VALUES
  ('listings.edit', 'Editar contenido, precio y disponibilidad'),
  ('listings.publish', 'Publicar, pausar y archivar'),
  ('imports.run', 'Importar archivos'),
  ('requests.view', 'Ver solicitudes recibidas'),
  ('quotes.manage', 'Enviar y retirar cotizaciones'),
  ('analytics.view', 'Ver métricas'),
  ('business.manage', 'Editar negocio y sucursales'),
  ('members.manage', 'Invitar y retirar miembros'),
  ('org.manage', 'Datos legales y cierre de la organización');
--> statement-breakpoint
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
WHERE r.code = 'OWNER'
  OR (r.code = 'ADMIN' AND p.code <> 'org.manage')
  OR (r.code = 'EMPLOYEE' AND p.code IN ('listings.edit', 'requests.view', 'quotes.manage'));
