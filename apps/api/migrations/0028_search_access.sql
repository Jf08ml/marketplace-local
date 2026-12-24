-- Búsqueda de texto (S3-04). El índice solo guarda texto; qué se ve lo deciden las vistas `pub`.

-- Minúsculas, sin tildes y sin símbolos. Conserva las medidas: «1/2» y «2,5» son una sola palabra.
-- Quita la «s» de los plurales en -as y -os, porque PostgreSQL no une los cortos: «aspas» y «aspa».
CREATE FUNCTION app.normalize_search(value text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  SELECT btrim(regexp_replace(regexp_replace(
    regexp_replace(
      regexp_replace(lower(public.unaccent('public.unaccent', coalesce(value, ''))),
        '(\d)/(\d)', '\1f\2', 'g'),
      '(\d)[.,](\d)', '\1d\2', 'g'),
    '[^a-z0-9]+', ' ', 'g'),
    '\m([a-z]{2,}[ao])s\M', '\1', 'g'))
$$;
--> statement-breakpoint
-- Como suena en español de Colombia: ll=y, b=v, s=z=c, c=k=qu, h muda, g=j ante e/i. Recibe texto
-- ya normalizado. Así «cuchiya» y «cuchilla» son iguales antes de medir su parecido.
CREATE FUNCTION app.sound_key(value text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  SELECT regexp_replace(
    translate(
      regexp_replace(regexp_replace(regexp_replace(replace(
        replace(replace(value, 'll', 'y'), 'ch', 'x'),
        'h', ''),
        'qu([ei])', 'k\1', 'g'),
        'c([ei])', 's\1', 'g'),
        'g([ei])', 'j\1', 'g'),
      'vzc', 'bsk'),
    '([a-z])\1', '\1', 'g')
$$;
--> statement-breakpoint
-- Palabras con significado, en orden y sin repetir: sin «de», «para» ni otras vacías.
CREATE FUNCTION app.search_words(value text) RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  SELECT coalesce(array_agg(w.word ORDER BY w.place), '{}')
  FROM (
    SELECT s.word, min(s.place) AS place
    FROM string_to_table(app.normalize_search(value), ' ') WITH ORDINALITY AS s (word, place)
    WHERE to_tsvector('pg_catalog.spanish', s.word) <> ''::tsvector
    GROUP BY s.word) w
$$;
--> statement-breakpoint
-- Prepara el texto de una publicación. Bloquea la fila: si alguien la está guardando, espera y lee
-- lo definitivo. Repetirla deja el mismo resultado.
CREATE FUNCTION app.build_search_document(target uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  item record;
  heading text;
  brand_model text;
  subject text;
BEGIN
  PERFORM 1 FROM public.listings l WHERE l.id = target FOR SHARE;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  SELECT l.organization_id, l.title, l.description, concat_ws(' ', l.brand, l.model_reference) AS brand_model,
    concat_ws(' ', c.name, parent.name, t.name) AS subject,
    coalesce(p.price_amount, s.price_amount) IS NOT NULL AS has_price,
    (SELECT count(*) FROM public.listing_images i WHERE i.listing_id = l.id) AS images
  INTO item
  FROM public.listings l
  JOIN public.categories c ON c.id = l.category_id
  LEFT JOIN public.categories parent ON parent.id = c.parent_id
  LEFT JOIN public.product_offers p ON p.listing_id = l.id
  LEFT JOIN public.service_offers s ON s.listing_id = l.id
  LEFT JOIN public.service_types t ON t.id = s.service_type_id
  WHERE l.id = target;
  heading := app.normalize_search(item.title);
  brand_model := app.normalize_search(item.brand_model);
  subject := app.normalize_search(item.subject);

  INSERT INTO public.listing_search_documents AS d
    (listing_id, organization_id, normalized_text, search_vector, quality_score, indexed_at)
  VALUES (target, item.organization_id,
    app.sound_key(concat_ws(' ', heading, brand_model, subject)),
    setweight(to_tsvector('pg_catalog.spanish', heading), 'A')
    || setweight(to_tsvector('pg_catalog.spanish', concat_ws(' ', brand_model, subject)), 'B')
    -- Referencias sin raíces, juntas y separadas: «HS-2020», «hs2020» y «hs 2020» se encuentran.
    || setweight(to_tsvector('pg_catalog.simple', concat_ws(' ', heading, brand_model,
      app.normalize_search(replace(concat_ws(' ', item.title, item.brand_model), '-', '')),
      regexp_replace(concat_ws(' ', heading, brand_model), '([a-z]{2,})(\d)', '\1 \2', 'g'))), 'B')
    || setweight(to_tsvector('pg_catalog.spanish', app.normalize_search(item.description)), 'C'),
    (CASE WHEN item.images > 0 THEN 0.4 ELSE 0 END)
      + (CASE WHEN item.has_price THEN 0.3 ELSE 0 END)
      + (CASE WHEN char_length(item.description) >= 40 THEN 0.3 ELSE 0 END),
    now())
  ON CONFLICT (listing_id) DO UPDATE SET organization_id = excluded.organization_id,
    normalized_text = excluded.normalized_text, search_vector = excluded.search_vector,
    quality_score = excluded.quality_score, indexed_at = excluded.indexed_at;
END
$$;
--> statement-breakpoint
-- La única puerta del worker: el alcance sale de la tarea, así que no lee ni escribe la tabla.
CREATE FUNCTION app.index_listing() RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT app.build_search_document(app.worker_subject_id('LISTING'))
$$;
--> statement-breakpoint
-- En la misma transacción que el cambio: si no se guarda, tampoco hay tarea. Precio, fotos y estado
-- también actualizan la publicación, así que basta este trigger. Una tarea por transacción.
CREATE FUNCTION app.enqueue_listing_index() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  PERFORM app.enqueue_job('search.reindex-listing', NEW.organization_id, 'LISTING', NEW.id, '{}',
    'search:' || NEW.id || ':' || pg_current_xact_id());
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER listings_search_index AFTER INSERT OR UPDATE ON listings
  FOR EACH ROW WHEN (NEW.status = 'PUBLISHED') EXECUTE FUNCTION app.enqueue_listing_index();
--> statement-breakpoint
ALTER TABLE listing_search_documents ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE search_synonyms ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT ON search_synonyms TO app_platform;
--> statement-breakpoint
CREATE POLICY search_synonyms_platform ON search_synonyms FOR SELECT TO app_platform
  USING ((SELECT app.is_platform_admin()));
--> statement-breakpoint
CREATE FUNCTION app.add_synonym(new_term text, new_expansion text, both_ways boolean) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.require_platform_admin();
  created uuid;
BEGIN
  IF cardinality(app.search_words(new_term)) NOT BETWEEN 1 AND 3
    OR cardinality(app.search_words(new_expansion)) NOT BETWEEN 1 AND 3
    OR app.search_words(new_term) = app.search_words(new_expansion) THEN
    RAISE EXCEPTION USING ERRCODE = 'MP400', MESSAGE = 'SYNONYM_INVALID';
  END IF;
  INSERT INTO public.search_synonyms (term, expansion, two_way, created_by)
  VALUES (new_term, new_expansion, both_ways, actor)
  ON CONFLICT DO NOTHING RETURNING id INTO created;
  IF created IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'MP409', MESSAGE = 'SYNONYM_EXISTS';
  END IF;
  INSERT INTO public.audit_logs (actor_user_id, actor_type, action, target_type, target_id, changes)
  VALUES (actor, 'PLATFORM', 'synonym.added', 'search_synonym', created,
    jsonb_build_object('term', new_term, 'expansion', new_expansion, 'twoWay', both_ways));
  RETURN created;
END
$$;
--> statement-breakpoint
CREATE FUNCTION app.remove_synonym(target uuid) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  actor uuid := app.require_platform_admin();
  removed record;
BEGIN
  DELETE FROM public.search_synonyms s WHERE s.id = target RETURNING s.term, s.expansion INTO removed;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'MP404', MESSAGE = 'SYNONYM_NOT_FOUND';
  END IF;
  INSERT INTO public.audit_logs (actor_user_id, actor_type, action, target_type, target_id, changes)
  VALUES (actor, 'PLATFORM', 'synonym.removed', 'search_synonym', target,
    jsonb_build_object('term', removed.term, 'expansion', removed.expansion));
END
$$;
--> statement-breakpoint
-- Solo lo publicado: el texto de un borrador no sale de la base (RT-02).
CREATE VIEW pub.listing_search_documents AS
SELECT l.id AS listing_id, l.business_id, l.category_id, l.listing_type, l.last_confirmed_at,
  d.normalized_text, d.search_vector, d.quality_score
FROM public.listing_search_documents d JOIN pub.listings l ON l.id = d.listing_id;
--> statement-breakpoint
-- Lo que se busca: una fila por palabra, hasta 8, con sus sinónimos ya incluidos. `fuzzy` pide
-- además palabras parecidas; solo si hay menos de 3 resultados exactos, y nunca con números o
-- palabras cortas, donde un parecido es otra cosa («18» y «16»).
CREATE FUNCTION pub.search_terms(value text)
RETURNS TABLE (word text, query text, fuzzy boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  WITH words AS (
    SELECT w.word, w.place::integer AS place
    FROM unnest(app.search_words(value)) WITH ORDINALITY AS w (word, place) WHERE w.place <= 8
  ), grams AS (
    SELECT a.place AS first, b.place AS last,
      (SELECT string_agg(m.word, ' ' ORDER BY m.place) FROM words m
       WHERE m.place BETWEEN a.place AND b.place) AS phrase
    FROM words a JOIN words b ON b.place BETWEEN a.place AND a.place + 2
  ), pairs AS (
    SELECT array_to_string(app.search_words(s.term), ' ') AS term, s.expansion
    FROM public.search_synonyms s
    UNION
    SELECT array_to_string(app.search_words(s.expansion), ' '), s.term
    FROM public.search_synonyms s WHERE s.two_way
  ), expansions AS (
    SELECT g.first, g.last, plainto_tsquery('pg_catalog.spanish', app.normalize_search(p.expansion)) AS query
    FROM grams g JOIN pairs p
      ON g.last - g.first = cardinality(string_to_array(p.term, ' ')) - 1
      AND (app.sound_key(g.phrase) = app.sound_key(p.term)
        OR to_tsvector('pg_catalog.spanish', g.phrase) = to_tsvector('pg_catalog.spanish', p.term)
        OR (g.phrase !~ '\d' AND char_length(g.phrase) >= 5
          AND public.similarity(app.sound_key(g.phrase), app.sound_key(p.term)) >= 0.5))
  ), queries AS (
    SELECT w.word, w.place,
      concat_ws(' | ',
        nullif(plainto_tsquery('pg_catalog.spanish', w.word)::text, ''),
        nullif(plainto_tsquery('pg_catalog.simple', w.word)::text, ''),
        (SELECT string_agg('(' || e.query::text || ')', ' | ') FROM expansions e
         WHERE w.place BETWEEN e.first AND e.last AND numnode(e.query) > 0)) AS query
    FROM words w
  )
  SELECT app.sound_key(q.word), q.query,
    char_length(q.word) >= 4 AND q.word !~ '\d' AND (
      SELECT count(*) FROM (
        SELECT 1 FROM pub.listing_search_documents d
        WHERE d.search_vector @@ q.query::tsquery LIMIT 3) found) < 3
  FROM queries q ORDER BY q.place
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.normalize_search(text), app.sound_key(text), app.search_words(text),
  app.build_search_document(uuid), app.index_listing(), app.enqueue_listing_index(),
  app.add_synonym(text, text, boolean), app.remove_synonym(uuid), pub.search_terms(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.index_listing() TO app_worker;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.add_synonym(text, text, boolean), app.remove_synonym(uuid)
  TO app_platform;
--> statement-breakpoint
GRANT SELECT ON pub.listing_search_documents TO app_public;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION pub.search_terms(text) TO app_public;
--> statement-breakpoint
-- El único par aprobado (CA-01). Los demás salen de las entrevistas.
INSERT INTO search_synonyms (term, expansion) VALUES ('cuchilla', 'aspa');
--> statement-breakpoint
SELECT app.build_search_document(l.id) FROM listings l WHERE l.status = 'PUBLISHED';
