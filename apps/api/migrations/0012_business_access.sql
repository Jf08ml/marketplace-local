-- Negocios, sucursales y ubicaciones (S2-03).
-- El worker y la plataforma no reciben acceso todavía: se concede con la tarea que lo use
-- (indexación en S3-04, panel de plataforma en S3-02).
CREATE TRIGGER businesses_updated_at BEFORE UPDATE ON businesses
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER branches_updated_at BEFORE UPDATE ON branches
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER business_locations_updated_at BEFORE UPDATE ON business_locations
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
-- Escritura en las tablas que dependen de un negocio: permiso y negocio propio sin archivar.
CREATE FUNCTION app.can_edit_business(target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT app.has_permission('business.manage') AND EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = target AND b.organization_id = app.current_org_id() AND b.status <> 'ARCHIVED')
$$;
--> statement-breakpoint
ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE business_categories ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE business_locations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Permisos por columna: ni el estado, ni el identificador web, ni la organización se cambian con
-- SQL directo.
GRANT SELECT ON businesses, business_categories, branches, business_locations TO app_user;
--> statement-breakpoint
GRANT INSERT (organization_id, name, slug, description, whatsapp_phone, public_phone,
  created_by, updated_by) ON businesses TO app_user;
--> statement-breakpoint
GRANT UPDATE (name, description, whatsapp_phone, public_phone, updated_by) ON businesses TO app_user;
--> statement-breakpoint
GRANT INSERT (organization_id, business_id, category_id, is_primary), DELETE
  ON business_categories TO app_user;
--> statement-breakpoint
GRANT INSERT (organization_id, business_id, name, phone, whatsapp_phone, opening_hours, is_primary,
  status, created_by, updated_by) ON branches TO app_user;
--> statement-breakpoint
GRANT UPDATE (name, phone, whatsapp_phone, opening_hours, is_primary, status, updated_by)
  ON branches TO app_user;
--> statement-breakpoint
GRANT INSERT (organization_id, business_id, branch_id, city_id, neighborhood_id, address,
  address_notes, position, visibility), DELETE ON business_locations TO app_user;
--> statement-breakpoint
GRANT UPDATE (city_id, neighborhood_id, address, address_notes, position, visibility)
  ON business_locations TO app_user;
--> statement-breakpoint
CREATE POLICY businesses_read ON businesses FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id()));
--> statement-breakpoint
CREATE POLICY business_categories_read ON business_categories FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id()));
--> statement-breakpoint
CREATE POLICY branches_read ON branches FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id()));
--> statement-breakpoint
CREATE POLICY business_locations_read ON business_locations FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id()));
--> statement-breakpoint
CREATE POLICY businesses_insert ON businesses FOR INSERT TO app_user
  WITH CHECK (organization_id = (SELECT app.current_org_id())
    AND (SELECT app.has_permission('business.manage'))
    AND created_by = (SELECT app.current_user_id())
    AND updated_by = (SELECT app.current_user_id()));
--> statement-breakpoint
CREATE POLICY businesses_update ON businesses FOR UPDATE TO app_user
  USING (organization_id = (SELECT app.current_org_id())
    AND (SELECT app.has_permission('business.manage')) AND status <> 'ARCHIVED')
  WITH CHECK (organization_id = (SELECT app.current_org_id())
    AND updated_by = (SELECT app.current_user_id()));
--> statement-breakpoint
CREATE POLICY business_categories_insert ON business_categories FOR INSERT TO app_user
  WITH CHECK (app.can_edit_business(business_id));
--> statement-breakpoint
CREATE POLICY business_categories_delete ON business_categories FOR DELETE TO app_user
  USING (app.can_edit_business(business_id));
--> statement-breakpoint
CREATE POLICY branches_insert ON branches FOR INSERT TO app_user
  WITH CHECK (app.can_edit_business(business_id)
    AND created_by = (SELECT app.current_user_id())
    AND updated_by = (SELECT app.current_user_id()));
--> statement-breakpoint
CREATE POLICY branches_update ON branches FOR UPDATE TO app_user
  USING (app.can_edit_business(business_id))
  WITH CHECK (app.can_edit_business(business_id)
    AND updated_by = (SELECT app.current_user_id()));
--> statement-breakpoint
CREATE POLICY business_locations_insert ON business_locations FOR INSERT TO app_user
  WITH CHECK (app.can_edit_business(business_id));
--> statement-breakpoint
CREATE POLICY business_locations_update ON business_locations FOR UPDATE TO app_user
  USING (app.can_edit_business(business_id)) WITH CHECK (app.can_edit_business(business_id));
--> statement-breakpoint
-- La ubicación de una sucursal se conserva con ella; solo se borra la base privada.
CREATE POLICY business_locations_delete ON business_locations FOR DELETE TO app_user
  USING (branch_id IS NULL AND app.can_edit_business(business_id));
--> statement-breakpoint
-- Un negocio en verificación no se archiva; uno suspendido, tampoco (documento 05, F3).
CREATE FUNCTION app.archive_business(target uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  org uuid := app.current_org_id();
  actor uuid := app.current_user_id();
  current_status text;
BEGIN
  SELECT b.status INTO current_status FROM public.businesses b
  WHERE b.id = target AND b.organization_id = org FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'BUSINESS_NOT_FOUND';
  END IF;
  IF NOT app.has_permission('org.manage') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP403', MESSAGE = 'OWNER_REQUIRED';
  END IF;
  IF current_status NOT IN ('DRAFT', 'REJECTED', 'ACTIVE') THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'BUSINESS_NOT_ARCHIVABLE';
  END IF;
  UPDATE public.businesses SET status = 'ARCHIVED', updated_by = actor WHERE id = target;
  INSERT INTO public.audit_logs
    (actor_user_id, actor_type, organization_id, action, target_type, target_id, changes)
  VALUES (actor, 'USER', org, 'business.archived', 'business', target,
    jsonb_build_object('from', current_status));
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.can_edit_business(uuid), app.archive_business(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.can_edit_business(uuid), app.archive_business(uuid) TO app_user;
--> statement-breakpoint
-- Vistas públicas: solo negocios activos de organizaciones activas.
CREATE VIEW pub.businesses AS
SELECT b.id, b.name, b.slug, b.description, b.whatsapp_phone, b.public_phone
FROM public.businesses b JOIN public.organizations o ON o.id = b.organization_id
WHERE b.status = 'ACTIVE' AND o.status = 'ACTIVE';
--> statement-breakpoint
CREATE VIEW pub.business_categories AS
SELECT bc.business_id, bc.category_id, bc.is_primary
FROM public.business_categories bc
JOIN pub.businesses b ON b.id = bc.business_id
JOIN pub.categories c ON c.id = bc.category_id;
--> statement-breakpoint
CREATE VIEW pub.branches AS
SELECT r.id, r.business_id, r.name, r.phone, r.whatsapp_phone, r.opening_hours, r.is_primary
FROM public.branches r JOIN pub.businesses b ON b.id = r.business_id
WHERE r.status = 'ACTIVE';
--> statement-breakpoint
-- CA-08. Una ubicación oculta no aparece. Una aproximada entrega el centro del barrio, nunca el
-- punto ni la dirección; si el barrio no tiene centro, sale sin punto.
CREATE VIEW pub.business_locations AS
SELECT l.business_id, l.branch_id, l.city_id, l.neighborhood_id, l.visibility,
  CASE WHEN l.visibility = 'PUBLIC' THEN l.address END AS address,
  CASE WHEN l.visibility = 'PUBLIC' THEN l.address_notes END AS address_notes,
  CASE l.visibility WHEN 'PUBLIC' THEN l.position WHEN 'APPROXIMATE' THEN n.center END AS position
FROM public.business_locations l
JOIN pub.businesses b ON b.id = l.business_id
LEFT JOIN public.branches r ON r.id = l.branch_id
LEFT JOIN public.neighborhoods n ON n.id = l.neighborhood_id
WHERE l.visibility IN ('PUBLIC', 'APPROXIMATE') AND (l.branch_id IS NULL OR r.status = 'ACTIVE');
--> statement-breakpoint
GRANT SELECT ON pub.businesses, pub.business_categories, pub.branches, pub.business_locations
  TO app_public;
