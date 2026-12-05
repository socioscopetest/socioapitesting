CREATE TABLE public.apify_digest_queries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  query_key text NOT NULL,
  category text NOT NULL,
  subtopic text NOT NULL,
  expression text NOT NULL,
  rationale text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'disabled' CHECK (status IN ('disabled','qa','approved')),
  production_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, query_key),
  CHECK (length(expression) BETWEEN 1 AND 500)
);
CREATE INDEX apify_digest_queries_user_category_idx ON public.apify_digest_queries (user_id, category);

CREATE TABLE public.apify_digest_query_validations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  query_id uuid NOT NULL REFERENCES public.apify_digest_queries(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL CHECK (to_status IN ('disabled','qa','approved')),
  expression text NOT NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX apify_digest_query_validations_query_idx ON public.apify_digest_query_validations (query_id, created_at DESC);
CREATE INDEX apify_digest_query_validations_user_idx ON public.apify_digest_query_validations (user_id);

CREATE TABLE public.apify_digest_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  query_id uuid REFERENCES public.apify_digest_queries(id) ON DELETE SET NULL,
  environment text NOT NULL DEFAULT 'qa' CHECK (environment IN ('qa','production')),
  apify_run_id text,
  actor_id text NOT NULL,
  actor_name text NOT NULL,
  dataset_id text,
  status text NOT NULL DEFAULT 'READY',
  input jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz,
  finished_at timestamptz,
  item_count integer NOT NULL DEFAULT 0,
  inserted_count integer NOT NULL DEFAULT 0,
  duplicate_count integer NOT NULL DEFAULT 0,
  status_message text,
  error_message text,
  stats jsonb NOT NULL DEFAULT '{}'::jsonb,
  usage jsonb NOT NULL DEFAULT '{}'::jsonb,
  cost_usd numeric,
  imported_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, apify_run_id)
);
CREATE INDEX apify_digest_runs_user_env_idx ON public.apify_digest_runs (user_id, environment, created_at DESC);
CREATE INDEX apify_digest_runs_query_idx ON public.apify_digest_runs (query_id);

CREATE TABLE public.apify_digest_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  environment text NOT NULL DEFAULT 'qa' CHECK (environment IN ('qa','production')),
  run_id uuid REFERENCES public.apify_digest_runs(id) ON DELETE SET NULL,
  query_id uuid REFERENCES public.apify_digest_queries(id) ON DELETE SET NULL,
  dedupe_key text NOT NULL,
  guid text,
  title text NOT NULL DEFAULT '',
  source text,
  source_url text,
  published_at timestamptz,
  publisher_url text,
  google_news_url text,
  image_url text,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  seen_count integer NOT NULL DEFAULT 1,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, environment, dedupe_key),
  UNIQUE (id, environment)
);
CREATE INDEX apify_digest_articles_user_env_pub_idx ON public.apify_digest_articles (user_id, environment, published_at DESC);
CREATE INDEX apify_digest_articles_run_idx ON public.apify_digest_articles (run_id);
CREATE INDEX apify_digest_articles_query_idx ON public.apify_digest_articles (query_id);

CREATE TABLE public.apify_digest_clusters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  environment text NOT NULL DEFAULT 'qa' CHECK (environment IN ('qa','production')),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  keywords text[] NOT NULL DEFAULT '{}'::text[],
  method text NOT NULL DEFAULT 'keyword' CHECK (method IN ('manual','keyword')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, environment, name),
  UNIQUE (id, environment)
);

CREATE TABLE public.apify_digest_cluster_articles (
  cluster_id uuid NOT NULL,
  article_id uuid NOT NULL,
  user_id uuid NOT NULL,
  environment text NOT NULL CHECK (environment IN ('qa','production')),
  assigned_by text NOT NULL DEFAULT 'keyword' CHECK (assigned_by IN ('manual','keyword')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cluster_id, article_id),
  FOREIGN KEY (cluster_id, environment) REFERENCES public.apify_digest_clusters(id, environment) ON DELETE CASCADE,
  FOREIGN KEY (article_id, environment) REFERENCES public.apify_digest_articles(id, environment) ON DELETE CASCADE
);
CREATE INDEX apify_digest_cluster_articles_article_idx ON public.apify_digest_cluster_articles (article_id, environment);
CREATE INDEX apify_digest_cluster_articles_user_idx ON public.apify_digest_cluster_articles (user_id);

CREATE TABLE public.apify_digest_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  default_max_items integer NOT NULL DEFAULT 10 CHECK (default_max_items BETWEEN 1 AND 20),
  fetch_article_details boolean NOT NULL DEFAULT false,
  fetch_article_page boolean NOT NULL DEFAULT false,
  production_unlocked boolean NOT NULL DEFAULT false CHECK (production_unlocked = false),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.apify_digest_queries, public.apify_digest_query_validations, public.apify_digest_runs, public.apify_digest_articles, public.apify_digest_clusters, public.apify_digest_cluster_articles, public.apify_digest_settings TO authenticated;
GRANT ALL ON public.apify_digest_queries, public.apify_digest_query_validations, public.apify_digest_runs, public.apify_digest_articles, public.apify_digest_clusters, public.apify_digest_cluster_articles, public.apify_digest_settings TO service_role;

ALTER TABLE public.apify_digest_queries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apify_digest_query_validations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apify_digest_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apify_digest_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apify_digest_clusters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apify_digest_cluster_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apify_digest_settings ENABLE ROW LEVEL SECURITY;

-- Owner-only access; new queries cannot start production-enabled.
CREATE POLICY "Owner reads apify queries" ON public.apify_digest_queries FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Owner inserts apify queries" ON public.apify_digest_queries FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id AND production_enabled = false);
CREATE POLICY "Owner updates apify queries" ON public.apify_digest_queries FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id AND production_enabled = false);
CREATE POLICY "Owner deletes apify queries" ON public.apify_digest_queries FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Owner reads apify validations" ON public.apify_digest_query_validations FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Owner inserts apify validations" ON public.apify_digest_query_validations FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);

-- Runs, articles, clusters: writes are QA-only until a manual production approval flow exists.
CREATE POLICY "Owner reads apify runs" ON public.apify_digest_runs FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Owner inserts qa apify runs" ON public.apify_digest_runs FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id AND environment = 'qa');
CREATE POLICY "Owner updates qa apify runs" ON public.apify_digest_runs FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id AND environment = 'qa') WITH CHECK ((SELECT auth.uid()) = user_id AND environment = 'qa');
CREATE POLICY "Owner deletes qa apify runs" ON public.apify_digest_runs FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id AND environment = 'qa');

CREATE POLICY "Owner reads apify articles" ON public.apify_digest_articles FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Owner inserts qa apify articles" ON public.apify_digest_articles FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id AND environment = 'qa');
CREATE POLICY "Owner updates qa apify articles" ON public.apify_digest_articles FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id AND environment = 'qa') WITH CHECK ((SELECT auth.uid()) = user_id AND environment = 'qa');
CREATE POLICY "Owner deletes qa apify articles" ON public.apify_digest_articles FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id AND environment = 'qa');

CREATE POLICY "Owner reads apify clusters" ON public.apify_digest_clusters FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Owner inserts qa apify clusters" ON public.apify_digest_clusters FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id AND environment = 'qa');
CREATE POLICY "Owner updates qa apify clusters" ON public.apify_digest_clusters FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id AND environment = 'qa') WITH CHECK ((SELECT auth.uid()) = user_id AND environment = 'qa');
CREATE POLICY "Owner deletes qa apify clusters" ON public.apify_digest_clusters FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id AND environment = 'qa');

CREATE POLICY "Owner reads apify cluster articles" ON public.apify_digest_cluster_articles FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Owner inserts qa apify cluster articles" ON public.apify_digest_cluster_articles FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id AND environment = 'qa');
CREATE POLICY "Owner deletes qa apify cluster articles" ON public.apify_digest_cluster_articles FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id AND environment = 'qa');

CREATE POLICY "Owner reads apify settings" ON public.apify_digest_settings FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Owner inserts apify settings" ON public.apify_digest_settings FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Owner updates apify settings" ON public.apify_digest_settings FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);