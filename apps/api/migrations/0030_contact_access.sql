-- Clics de contacto (S4-02). Nadie lee la tabla directamente: las métricas del negocio llegan con
-- S4-12, por su propia función. Sin políticas, RLS niega todo.
ALTER TABLE contact_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Única entrada, desde la web pública. No devuelve si guardó algo: así no revela negocios
-- suspendidos ni publicaciones retiradas. Una publicación o sede que ya no se ve queda vacía, pero
-- el contacto cuenta. `visitor_user` solo excluye a los miembros del negocio; no se guarda.
CREATE FUNCTION pub.record_contact(business_slug text, listing_slug text, branch_name text,
  contact_channel text, visitor text, visitor_user uuid) RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
  INSERT INTO public.contact_events
    (organization_id, business_id, branch_id, listing_id, channel, visitor_hash)
  SELECT b.organization_id, b.id,
    (SELECT r.id FROM pub.branches r WHERE r.business_id = b.id AND r.name = branch_name),
    (SELECT l.id FROM pub.listings l WHERE l.business_id = b.id AND l.slug = listing_slug),
    contact_channel, visitor
  FROM public.businesses b JOIN pub.businesses p ON p.id = b.id
  WHERE p.slug = business_slug AND NOT EXISTS (
    SELECT 1 FROM public.memberships m
    WHERE m.organization_id = b.organization_id AND m.user_id = visitor_user
      AND m.status = 'ACTIVE')
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION pub.record_contact(text, text, text, text, text, uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION pub.record_contact(text, text, text, text, text, uuid) TO app_public;
