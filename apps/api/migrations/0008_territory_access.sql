-- Territorio y categorías (S2-02): catálogos de solo lectura y vistas públicas.
CREATE TRIGGER cities_updated_at BEFORE UPDATE ON cities
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER neighborhoods_updated_at BEFORE UPDATE ON neighborhoods
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER categories_updated_at BEFORE UPDATE ON categories
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
-- Solo dos niveles: el padre no puede tener padre, ni recibirlo quien ya tiene hijas.
CREATE FUNCTION app.check_category_depth() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.parent_id IS NOT NULL AND (
    NEW.parent_id = NEW.id
    OR EXISTS (SELECT 1 FROM public.categories c WHERE c.id = NEW.parent_id AND c.parent_id IS NOT NULL)
    OR EXISTS (SELECT 1 FROM public.categories c WHERE c.parent_id = NEW.id)
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'check_violation', MESSAGE = 'CATEGORY_DEPTH';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.check_category_depth() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER categories_depth BEFORE INSERT OR UPDATE OF parent_id ON categories
  FOR EACH ROW EXECUTE FUNCTION app.check_category_depth();
--> statement-breakpoint
ALTER TABLE countries ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE cities ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE neighborhoods ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- No contienen datos de organizaciones: todos los roles internos los leen completos.
-- La edición desde /admin se concede con esa pantalla (RF-ADM-04).
GRANT SELECT ON countries, departments, cities, neighborhoods, categories
  TO app_user, app_worker, app_platform;
--> statement-breakpoint
CREATE POLICY countries_read ON countries FOR SELECT
  TO app_user, app_worker, app_platform USING (true);
--> statement-breakpoint
CREATE POLICY departments_read ON departments FOR SELECT
  TO app_user, app_worker, app_platform USING (true);
--> statement-breakpoint
CREATE POLICY cities_read ON cities FOR SELECT
  TO app_user, app_worker, app_platform USING (true);
--> statement-breakpoint
CREATE POLICY neighborhoods_read ON neighborhoods FOR SELECT
  TO app_user, app_worker, app_platform USING (true);
--> statement-breakpoint
CREATE POLICY categories_read ON categories FOR SELECT
  TO app_user, app_worker, app_platform USING (true);
--> statement-breakpoint
-- Incluye las ciudades inactivas: hacen falta para la dirección de notificaciones.
CREATE VIEW pub.cities AS
SELECT c.id, c.name, c.slug, d.name AS department, c.is_active
FROM public.cities c JOIN public.departments d ON d.id = c.department_id;
--> statement-breakpoint
CREATE VIEW pub.neighborhoods AS
SELECT n.id, n.city_id, n.name, n.slug, n.zone
FROM public.neighborhoods n JOIN public.cities c ON c.id = n.city_id
WHERE c.is_active;
--> statement-breakpoint
-- Una subcategoría solo es visible si su categoría también está activa.
CREATE VIEW pub.categories AS
SELECT c.id, c.parent_id, c.name, c.slug, c.allowed_listing_types, c.sort_order
FROM public.categories c LEFT JOIN public.categories p ON p.id = c.parent_id
WHERE c.is_active AND (c.parent_id IS NULL OR p.is_active);
--> statement-breakpoint
GRANT SELECT ON pub.cities, pub.neighborhoods, pub.categories TO app_public;
--> statement-breakpoint
-- El alta exige ahora la ciudad de notificaciones.
DROP FUNCTION app.create_organization(text, text, text, text, text, text, text);
--> statement-breakpoint
CREATE FUNCTION app.create_organization(
  org_name text, org_type text, legal_name text, document_type text, document_number text,
  notification_address text, notification_city_id uuid, phone text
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
  IF NOT EXISTS (SELECT 1 FROM public.cities c WHERE c.id = notification_city_id) THEN
    RAISE EXCEPTION USING ERRCODE = 'MP400', MESSAGE = 'CITY_NOT_FOUND';
  END IF;

  INSERT INTO public.organizations (name, type, owner_accepted_at, created_by, updated_by)
  VALUES (org_name, org_type, now(), actor, actor)
  RETURNING id INTO org;

  BEGIN
    INSERT INTO public.organization_legal_info
      (organization_id, legal_name, document_type, document_number, notification_address,
       notification_city_id, phone)
    VALUES (org, legal_name, document_type, document_number, notification_address,
      notification_city_id, phone);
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
REVOKE ALL ON FUNCTION
  app.create_organization(text, text, text, text, text, text, uuid, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION
  app.create_organization(text, text, text, text, text, text, uuid, text) TO app_user;
