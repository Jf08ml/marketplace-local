-- El centro de un barrio sirve para buscar cerca de él (S4-01). Ya era público: es el punto que
-- entrega una ubicación aproximada. Nulo mientras no se conozca.
CREATE OR REPLACE VIEW pub.neighborhoods AS
SELECT n.id, n.city_id, n.name, n.slug, n.zone, n.center
FROM public.neighborhoods n JOIN public.cities c ON c.id = n.city_id
WHERE c.is_active;
