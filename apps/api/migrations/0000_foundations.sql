-- Toda función nueva queda cerrada: EXECUTE se concede una por una.
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
--> statement-breakpoint
CREATE SCHEMA app;
--> statement-breakpoint
-- Vistas públicas del marketplace: lo único que puede leer app_public.
CREATE SCHEMA pub;
--> statement-breakpoint
GRANT USAGE ON SCHEMA app TO app_user, app_platform, app_worker;
--> statement-breakpoint
GRANT USAGE ON SCHEMA pub TO app_public;
