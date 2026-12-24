-- Búsquedas, vistas y su revisión (S4-05). Ningún rol lee ni escribe estas tablas directamente: sin
-- políticas, RLS niega todo. Las funciones públicas no devuelven si guardaron algo.
ALTER TABLE listing_views ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE business_profile_views ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE search_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE search_term_reviews ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- `visitor_user` solo excluye a los miembros del negocio; no se guarda. Repetir la visita el mismo
-- día no cuenta, aunque llegue desde otro lugar.
CREATE FUNCTION pub.record_view(business_slug text, listing_slug text, view_source text,
  visitor text, visitor_user uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  target record;
BEGIN
  SELECT b.organization_id, b.id INTO target
  FROM public.businesses b JOIN pub.businesses p ON p.id = b.id
  WHERE p.slug = business_slug AND NOT EXISTS (
    SELECT 1 FROM public.memberships m
    WHERE m.organization_id = b.organization_id AND m.user_id = visitor_user
      AND m.status = 'ACTIVE');
  IF NOT FOUND THEN
    RETURN;
  END IF;
  IF listing_slug IS NULL THEN
    INSERT INTO public.business_profile_views (organization_id, business_id, visitor_hash, source)
    VALUES (target.organization_id, target.id, visitor, view_source) ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.listing_views
      (organization_id, business_id, listing_id, visitor_hash, source)
    SELECT target.organization_id, target.id, l.id, visitor, view_source
    FROM pub.listings l WHERE l.business_id = target.id AND l.slug = listing_slug
    ON CONFLICT DO NOTHING;
  END IF;
END
$$;
--> statement-breakpoint
-- `query` ya viene sin correos ni teléfonos. Una categoría o un barrio inventados no se guardan.
CREATE FUNCTION pub.record_search(query text, redacted boolean, used_filters jsonb,
  city_slug text, neighborhood_slug text, results smallint, visitor text) RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
  INSERT INTO public.search_events (visitor_hash, query_text, normalized_query, filters, city_id,
    neighborhood_id, results_count)
  SELECT visitor, query,
    CASE WHEN NOT redacted THEN nullif(app.normalize_search(query), '') END,
    CASE WHEN NOT used_filters ? 'category' OR EXISTS (
        SELECT 1 FROM pub.categories k WHERE k.slug = used_filters ->> 'category')
      THEN used_filters ELSE used_filters - 'category' END,
    c.id,
    (SELECT n.id FROM pub.neighborhoods n WHERE n.city_id = c.id AND n.slug = neighborhood_slug),
    results
  FROM pub.cities c WHERE c.slug = city_slug AND c.is_active
$$;
--> statement-breakpoint
-- Solo búsquedas sin filtros: con ellos, no hallar nada no dice que falte oferta. Cuenta visitantes
-- distintos por día, así que nadie infla un término repitiéndolo.
CREATE FUNCTION app.empty_search_terms() RETURNS TABLE (term text, example text, searches integer,
  last_searched_at timestamptz, classification text, notes text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  PERFORM app.require_platform_admin();
  RETURN QUERY
    SELECT e.normalized_query, (array_agg(e.query_text ORDER BY e.created_at DESC))[1],
      count(DISTINCT e.visitor_hash)::integer, max(e.created_at), r.classification, r.notes
    FROM public.search_events e
    LEFT JOIN public.search_term_reviews r ON r.normalized_query = e.normalized_query
    WHERE e.results_count = 0 AND e.normalized_query IS NOT NULL
      AND e.filters = '{}' AND e.neighborhood_id IS NULL
    GROUP BY e.normalized_query, r.classification, r.notes;
END
$$;
--> statement-breakpoint
CREATE FUNCTION app.review_search_term(reviewed_term text, term_class text, review_notes text)
RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.require_platform_admin();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.search_events e
    WHERE e.normalized_query = reviewed_term AND e.results_count = 0) THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'TERM_NOT_FOUND';
  END IF;
  INSERT INTO public.search_term_reviews AS r (normalized_query, classification, notes, reviewed_by)
  VALUES (reviewed_term, term_class, review_notes, actor)
  ON CONFLICT (normalized_query) DO UPDATE SET classification = excluded.classification,
    notes = excluded.notes, reviewed_by = excluded.reviewed_by, reviewed_at = now();
END
$$;
--> statement-breakpoint
-- Retención (documento 03, §13). Repetirla o ejecutarla en dos workers a la vez no cambia nada.
CREATE FUNCTION app.purge_analytics() RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
  DELETE FROM public.contact_events WHERE created_at < now() - interval '90 days';
  DELETE FROM public.listing_views WHERE created_at < now() - interval '90 days';
  DELETE FROM public.business_profile_views WHERE created_at < now() - interval '90 days';
  DELETE FROM public.search_events WHERE created_at < now() - interval '90 days';
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION pub.record_view(text, text, text, text, uuid),
  pub.record_search(text, boolean, jsonb, text, text, smallint, text), app.empty_search_terms(),
  app.review_search_term(text, text, text), app.purge_analytics() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION pub.record_view(text, text, text, text, uuid),
  pub.record_search(text, boolean, jsonb, text, text, smallint, text) TO app_public;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.empty_search_terms(), app.review_search_term(text, text, text)
  TO app_platform;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.purge_analytics() TO app_worker;
