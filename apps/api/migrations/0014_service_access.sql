-- Servicios y cobertura (S2-04).
-- El worker y la plataforma no reciben acceso todavía: se concede con la tarea que lo use.
CREATE TRIGGER service_types_updated_at BEFORE UPDATE ON service_types
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER service_profiles_updated_at BEFORE UPDATE ON service_profiles
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
ALTER TABLE service_types ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE service_profiles ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE service_profile_types ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE service_coverage_areas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Catálogo sin datos de organizaciones, igual que las categorías.
GRANT SELECT ON service_types TO app_user, app_worker, app_platform;
--> statement-breakpoint
CREATE POLICY service_types_read ON service_types FOR SELECT
  TO app_user, app_worker, app_platform USING (true);
--> statement-breakpoint
GRANT SELECT, DELETE ON service_profiles, service_profile_types, service_coverage_areas TO app_user;
--> statement-breakpoint
GRANT INSERT (organization_id, business_id, headline, bio, years_experience, accepts_requests,
  provides_warranty, created_by, updated_by) ON service_profiles TO app_user;
--> statement-breakpoint
GRANT UPDATE (headline, bio, years_experience, accepts_requests, provides_warranty, updated_by)
  ON service_profiles TO app_user;
--> statement-breakpoint
GRANT INSERT (organization_id, service_profile_id, service_type_id)
  ON service_profile_types TO app_user;
--> statement-breakpoint
-- Sin UPDATE: la cobertura se reemplaza completa.
GRANT INSERT (organization_id, business_id, area_type, city_id, neighborhood_id, center, radius_m)
  ON service_coverage_areas TO app_user;
--> statement-breakpoint
CREATE POLICY service_profiles_read ON service_profiles FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id()));
--> statement-breakpoint
CREATE POLICY service_profile_types_read ON service_profile_types FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id()));
--> statement-breakpoint
CREATE POLICY service_coverage_areas_read ON service_coverage_areas FOR SELECT TO app_user
  USING (organization_id = (SELECT app.current_org_id()));
--> statement-breakpoint
CREATE POLICY service_profiles_insert ON service_profiles FOR INSERT TO app_user
  WITH CHECK (app.can_edit_business(business_id)
    AND created_by = (SELECT app.current_user_id())
    AND updated_by = (SELECT app.current_user_id()));
--> statement-breakpoint
CREATE POLICY service_profiles_update ON service_profiles FOR UPDATE TO app_user
  USING (app.can_edit_business(business_id))
  WITH CHECK (app.can_edit_business(business_id)
    AND updated_by = (SELECT app.current_user_id()));
--> statement-breakpoint
CREATE POLICY service_profiles_delete ON service_profiles FOR DELETE TO app_user
  USING (app.can_edit_business(business_id));
--> statement-breakpoint
CREATE POLICY service_profile_types_insert ON service_profile_types FOR INSERT TO app_user
  WITH CHECK (EXISTS (SELECT 1 FROM service_profiles p
    WHERE p.id = service_profile_id AND app.can_edit_business(p.business_id)));
--> statement-breakpoint
CREATE POLICY service_profile_types_delete ON service_profile_types FOR DELETE TO app_user
  USING (EXISTS (SELECT 1 FROM service_profiles p
    WHERE p.id = service_profile_id AND app.can_edit_business(p.business_id)));
--> statement-breakpoint
CREATE POLICY service_coverage_areas_insert ON service_coverage_areas FOR INSERT TO app_user
  WITH CHECK (app.can_edit_business(business_id));
--> statement-breakpoint
CREATE POLICY service_coverage_areas_delete ON service_coverage_areas FOR DELETE TO app_user
  USING (app.can_edit_business(business_id));
--> statement-breakpoint
CREATE VIEW pub.service_types AS
SELECT t.id, t.category_id, t.name, t.slug, t.sort_order
FROM public.service_types t JOIN pub.categories c ON c.id = t.category_id
WHERE t.is_active;
--> statement-breakpoint
CREATE VIEW pub.service_profiles AS
SELECT p.business_id, p.headline, p.bio, p.years_experience, p.accepts_requests, p.provides_warranty
FROM public.service_profiles p JOIN pub.businesses b ON b.id = p.business_id;
--> statement-breakpoint
CREATE VIEW pub.service_profile_types AS
SELECT p.business_id, pt.service_type_id
FROM public.service_profile_types pt
JOIN public.service_profiles p ON p.id = pt.service_profile_id
JOIN pub.businesses b ON b.id = p.business_id
JOIN pub.service_types t ON t.id = pt.service_type_id;
--> statement-breakpoint
-- CA-08. De un radio solo se sabe la ciudad: ni el centro ni la distancia, que juntos o por
-- comparación permitirían ubicar la casa del técnico.
CREATE VIEW pub.service_coverage_areas AS
SELECT a.business_id, a.area_type, a.city_id, a.neighborhood_id
FROM public.service_coverage_areas a JOIN pub.businesses b ON b.id = a.business_id;
--> statement-breakpoint
GRANT SELECT ON pub.service_types, pub.service_profiles, pub.service_profile_types,
  pub.service_coverage_areas TO app_public;
