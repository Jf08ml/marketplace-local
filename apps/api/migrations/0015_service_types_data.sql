-- Tipos de servicio provisionales (S2-04): se confirman o ajustan con las entrevistas (S1-08).
INSERT INTO service_types (category_id, name, slug, is_active, sort_order)
SELECT c.id, v.name, v.slug, true, v.position
FROM (VALUES
  ('plomeria', 'Reparación de fugas', 'reparacion-de-fugas', 10),
  ('plomeria', 'Destape de cañerías', 'destape-de-canerias', 20),
  ('plomeria', 'Instalación de sanitarios y grifería', 'instalacion-de-sanitarios-y-griferia', 30),
  ('plomeria', 'Lavado de tanques de agua', 'lavado-de-tanques-de-agua', 40),
  ('electricidad', 'Reparación de fallas eléctricas', 'reparacion-de-fallas-electricas', 10),
  ('electricidad', 'Instalación de tomas e interruptores', 'instalacion-de-tomas-e-interruptores', 20),
  ('electricidad', 'Instalación de lámparas y ventiladores', 'instalacion-de-lamparas-y-ventiladores', 30),
  ('aires-acondicionados', 'Instalación de aires acondicionados', 'instalacion-de-aires', 10),
  ('aires-acondicionados', 'Mantenimiento de aires acondicionados', 'mantenimiento-de-aires', 20),
  ('aires-acondicionados', 'Reparación de aires acondicionados', 'reparacion-de-aires', 30),
  ('reparacion-de-electrodomesticos', 'Reparación de neveras', 'reparacion-de-neveras', 10),
  ('reparacion-de-electrodomesticos', 'Reparación de lavadoras', 'reparacion-de-lavadoras', 20),
  ('reparacion-de-electrodomesticos', 'Reparación de estufas', 'reparacion-de-estufas', 30),
  ('reparacion-de-celulares', 'Cambio de pantalla de celular', 'cambio-de-pantalla-de-celular', 10),
  ('reparacion-de-celulares', 'Cambio de batería de celular', 'cambio-de-bateria-de-celular', 20),
  ('reparacion-de-celulares', 'Diagnóstico de celulares', 'diagnostico-de-celulares', 30)
) AS v (category, name, slug, position)
JOIN categories c ON c.slug = v.category;
