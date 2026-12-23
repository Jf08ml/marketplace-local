-- Vistas públicas de publicaciones (S3-03). Frontera de seguridad: cada columna está aprobada en
-- la prueba de columnas expuestas de test/territory.test.ts.
CREATE OR REPLACE VIEW pub.businesses AS
SELECT b.id, b.name, b.slug, b.description, b.whatsapp_phone, b.public_phone,
  m.variants AS logo, b.verified_at IS NOT NULL AS is_verified
FROM public.businesses b JOIN public.organizations o ON o.id = b.organization_id
LEFT JOIN public.media_assets m ON m.id = b.logo_media_id AND m.status = 'READY'
WHERE b.status = 'ACTIVE' AND o.status = 'ACTIVE';
--> statement-breakpoint
-- Ciudades donde está o atiende un negocio. Solo la ciudad, también si la ubicación es oculta:
-- sin ella el negocio no aparecería en ninguna página. No entrega barrio, dirección ni punto.
CREATE VIEW pub.business_cities AS
SELECT l.business_id, l.city_id
FROM public.business_locations l
JOIN pub.businesses b ON b.id = l.business_id
LEFT JOIN public.branches r ON r.id = l.branch_id
WHERE l.branch_id IS NULL OR r.status = 'ACTIVE'
UNION
SELECT a.business_id, a.city_id
FROM public.service_coverage_areas a JOIN pub.businesses b ON b.id = a.business_id;
--> statement-breakpoint
-- Sin el código interno, el motivo del estado ni la organización.
CREATE VIEW pub.listings AS
SELECT l.id, l.business_id, l.category_id, l.listing_type, l.slug, l.title, l.description, l.brand,
  l.model_reference, l.last_confirmed_at
FROM public.listings l
JOIN pub.businesses b ON b.id = l.business_id
JOIN pub.categories c ON c.id = l.category_id
WHERE l.status = 'PUBLISHED';
--> statement-breakpoint
CREATE VIEW pub.product_offers AS
SELECT o.listing_id, o.price_type, o.price_amount, o.unit, o.availability
FROM public.product_offers o JOIN pub.listings l ON l.id = o.listing_id;
--> statement-breakpoint
CREATE VIEW pub.service_offers AS
SELECT o.listing_id, o.service_type_id, o.pricing_model, o.price_amount, o.visit_fee_amount
FROM public.service_offers o JOIN pub.listings l ON l.id = o.listing_id;
--> statement-breakpoint
CREATE VIEW pub.listing_images AS
SELECT i.listing_id, i.position, m.variants
FROM public.listing_images i
JOIN pub.listings l ON l.id = i.listing_id
JOIN public.media_assets m ON m.id = i.media_id
WHERE m.status = 'READY';
--> statement-breakpoint
GRANT SELECT ON pub.business_cities, pub.listings, pub.product_offers, pub.service_offers,
  pub.listing_images TO app_public;
