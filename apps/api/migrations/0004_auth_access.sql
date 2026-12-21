-- Autenticación (app_auth). Credenciales, sesiones y enlaces solo los ve este rol.
-- Los cambios de estado de la cuenta pasan por funciones.
CREATE FUNCTION app.activate_user(target uuid) RETURNS boolean
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
  WITH updated AS (
    UPDATE public.users SET status = 'ACTIVE', email_verified_at = now()
    WHERE id = target AND status = 'PENDING_VERIFICATION'
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM updated)
$$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA app TO app_auth;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.activate_user(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.activate_user(uuid) TO app_auth;
--> statement-breakpoint
CREATE TRIGGER auth_accounts_updated_at BEFORE UPDATE ON auth_accounts
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
CREATE TRIGGER two_factor_credentials_updated_at BEFORE UPDATE ON two_factor_credentials
  FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
--> statement-breakpoint
ALTER TABLE auth_accounts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE verification_tokens ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE two_factor_credentials ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE user_consents ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT (id, email, status, email_verified_at), INSERT (email), UPDATE (last_login_at)
  ON users TO app_auth;
--> statement-breakpoint
CREATE POLICY users_auth_read ON users FOR SELECT TO app_auth USING (true);
--> statement-breakpoint
CREATE POLICY users_auth_insert ON users FOR INSERT TO app_auth
  WITH CHECK (status = 'PENDING_VERIFICATION' AND email_verified_at IS NULL);
--> statement-breakpoint
CREATE POLICY users_auth_update ON users FOR UPDATE TO app_auth USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT INSERT (user_id, full_name) ON user_profiles TO app_auth;
--> statement-breakpoint
CREATE POLICY user_profiles_auth_insert ON user_profiles FOR INSERT TO app_auth WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT (user_id, revoked_at) ON platform_admins TO app_auth;
--> statement-breakpoint
CREATE POLICY platform_admins_auth_read ON platform_admins FOR SELECT TO app_auth USING (true);
--> statement-breakpoint
GRANT SELECT, INSERT ON auth_accounts, sessions, verification_tokens, two_factor_credentials
  TO app_auth;
--> statement-breakpoint
GRANT UPDATE (password_hash) ON auth_accounts TO app_auth;
--> statement-breakpoint
GRANT UPDATE (revoked_at, two_factor_verified_at, expires_at) ON sessions TO app_auth;
--> statement-breakpoint
GRANT UPDATE (used_at) ON verification_tokens TO app_auth;
--> statement-breakpoint
GRANT UPDATE (secret_encrypted, backup_codes_hash, last_used_step, enabled_at)
  ON two_factor_credentials TO app_auth;
--> statement-breakpoint
CREATE POLICY auth_accounts_auth ON auth_accounts TO app_auth USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY sessions_auth ON sessions TO app_auth USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY verification_tokens_auth ON verification_tokens TO app_auth
  USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY two_factor_credentials_auth ON two_factor_credentials TO app_auth
  USING (true) WITH CHECK (true);
--> statement-breakpoint
-- Consentimientos: solo inserción. La persona puede consultar los suyos.
GRANT INSERT ON user_consents TO app_auth;
--> statement-breakpoint
CREATE POLICY user_consents_auth_insert ON user_consents FOR INSERT TO app_auth WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT ON user_consents TO app_user;
--> statement-breakpoint
CREATE POLICY user_consents_self ON user_consents FOR SELECT TO app_user
  USING (user_id = (SELECT app.account_user_id()));
