-- TCGo catalog schema (Pokemon V1).
-- Run this once against a fresh Supabase project (SQL editor or psql).
-- Subsequent seed/cron runs upsert into these tables — no destructive
-- changes here so re-running is safe.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

------------------------------------------------------------------
-- cards_catalog : seeded once from TCGCSV, refreshed when new sets drop
------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cards_catalog (
  product_id    BIGINT PRIMARY KEY,            -- TCGPlayer's canonical ID
  name          TEXT NOT NULL,
  clean_name    TEXT,
  image_url     TEXT,
  category_id   INT  NOT NULL,                 -- 3 = Pokemon
  group_id      INT  NOT NULL,                 -- TCGPlayer set ID
  group_name    TEXT,                          -- "Obsidian Flames" etc.
  url           TEXT,                          -- TCGPlayer product URL
  rarity        TEXT,                          -- "Double Rare", "Common", ...
  number        TEXT,                          -- "125/197" (printed number)
  card_type     TEXT,                          -- "Pokemon", "Trainer", "Energy"
  stage         TEXT,                          -- "Basic", "Stage 1", ...
  hp            TEXT,
  language      TEXT DEFAULT 'EN',             -- 'EN' | 'JP'
  extended_data JSONB DEFAULT '[]'::jsonb,     -- no longer written; see below
  modified_on   TIMESTAMPTZ,                   -- TCGCSV's last-modified
  seeded_at     TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- extended_data held everything else TCGCSV returns (~48 MB). Nothing reads
-- it and the seed stopped writing it on 2026-11-28; clear old values once by
-- hand, then VACUUM FULL cards_catalog to give the space back:
--   UPDATE cards_catalog SET extended_data = '[]'::jsonb WHERE extended_data <> '[]'::jsonb;

-- Fuzzy name search (powers the add-to-collection autocomplete).
CREATE INDEX IF NOT EXISTS cards_catalog_name_trgm
  ON cards_catalog USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS cards_catalog_group_idx
  ON cards_catalog (group_id);

CREATE INDEX IF NOT EXISTS cards_catalog_rarity_idx
  ON cards_catalog (rarity);

-- search_catalog filters with ILIKE '%…%' on rarity and group_name, and a
-- plain btree index cannot answer a leading-wildcard match — it was only ever
-- helping exact-equality lookups. These are the trigram equivalents, which
-- can. Without them a rarity or set search reads all 63k rows.
CREATE INDEX IF NOT EXISTS cards_catalog_rarity_trgm
  ON cards_catalog USING gin (rarity gin_trgm_ops);

CREATE INDEX IF NOT EXISTS cards_catalog_group_name_trgm
  ON cards_catalog USING gin (group_name gin_trgm_ops);

-- The set's release date (TCGCSV group publishedOn), for the Newest sort.
-- NULL for promo and misc groups, whose publishedOn is only a build stamp.
-- Added after launch, so ALTER rather than in the CREATE above; the nightly
-- seed fills it.
ALTER TABLE cards_catalog ADD COLUMN IF NOT EXISTS released_on DATE;

CREATE INDEX IF NOT EXISTS cards_catalog_released_on_idx
  ON cards_catalog (released_on DESC NULLS LAST);

-- Every search filters on language now that both are searched by default.
CREATE INDEX IF NOT EXISTS cards_catalog_language_idx
  ON cards_catalog (language);

-- Number searches match the whole value or up to the slash ("012", "012/202",
-- "GG44/GG70"), which is a leading-anchored pattern trigrams handle well.
CREATE INDEX IF NOT EXISTS cards_catalog_number_trgm
  ON cards_catalog USING gin (number gin_trgm_ops);

------------------------------------------------------------------
-- card_prices : daily upsert by cron, history kept inline as JSONB
------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS card_prices (
  product_id BIGINT PRIMARY KEY REFERENCES cards_catalog(product_id) ON DELETE CASCADE,
  -- All sub-types in one doc:
  --   { "Normal": { market, low, mid, high, directLow },
  --     "Holofoil": { ... }, "Reverse Holofoil": { ... } }
  prices     JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Time series, newest first, a point only on days the price changed
  -- (see snapshot_prices_range below), covering the last 365 days.
  --   [{ "date": "2026-05-29", "market": 22.50 }, ...]
  history    JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Trigger to keep updated_at fresh on any change.
CREATE OR REPLACE FUNCTION touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS card_prices_touch ON card_prices;
CREATE TRIGGER card_prices_touch
  BEFORE UPDATE ON card_prices
  FOR EACH ROW
  EXECUTE FUNCTION touch_updated_at();

DROP TRIGGER IF EXISTS cards_catalog_touch ON cards_catalog;
CREATE TRIGGER cards_catalog_touch
  BEFORE UPDATE ON cards_catalog
  FOR EACH ROW
  EXECUTE FUNCTION touch_updated_at();

------------------------------------------------------------------
-- Row Level Security : catalog & prices are public, read-only from client
------------------------------------------------------------------
ALTER TABLE cards_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE card_prices   ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "catalog public read" ON cards_catalog;
CREATE POLICY "catalog public read"
  ON cards_catalog FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "prices public read" ON card_prices;
CREATE POLICY "prices public read"
  ON card_prices FOR SELECT
  USING (true);

-- All writes happen via the service role (seed script + cron),
-- which bypasses RLS, so no INSERT/UPDATE policies are needed.

------------------------------------------------------------------
-- History is CHANGE-ONLY: a point is stored on the days a card's market
-- price changed, newest first, and readers carry each price forward to the
-- next point (shared/price-history.ts). A card's price moves on about 81 of
-- 268 days, so one point a day kept ~3x the data, and rewriting every card's
-- whole history every night left ~200 MB of dead space in card_prices on a
-- 500 MB plan (measured 2026-11-28: 317 MB table, 98 MB live).
--
-- {"date": ..., "market": null} marks the day TCGPlayer stopped publishing a
-- price, so a card that went quiet does not chart its old price as current.
------------------------------------------------------------------

-- Drops every point whose market equals the next older point's, keeping the
-- oldest point of each run. Newest first. Running it twice changes nothing.
CREATE OR REPLACE FUNCTION compact_price_history(h JSONB)
RETURNS JSONB AS $$
  SELECT COALESCE(jsonb_agg(elem ORDER BY d DESC), '[]'::jsonb)
  FROM (
    SELECT elem, d,
           (elem->'market') IS DISTINCT FROM lag(elem->'market') OVER (ORDER BY d) AS changed
    FROM (
      SELECT e AS elem, e->>'date' AS d
      FROM jsonb_array_elements(COALESCE(h, '[]'::jsonb)) e
    ) points
  ) runs
  WHERE changed;
$$ LANGUAGE sql IMMUTABLE;

-- Keeps points newer than `cutoff`, plus the newest point on or before it:
-- with change-only points that one is still the price at the start of the
-- year, so dropping it would blank the oldest days of the chart.
CREATE OR REPLACE FUNCTION trim_price_history(h JSONB, cutoff DATE)
RETURNS JSONB AS $$
  -- The anchor is found once per call, not once per point: a per-point
  -- subquery made converting old 268-point rows quadratic.
  WITH pts AS (
    SELECT e, (e->>'date')::date AS d
    FROM jsonb_array_elements(COALESCE(h, '[]'::jsonb)) e
  ),
  anchor AS (SELECT max(d) AS d FROM pts WHERE d <= cutoff)
  SELECT COALESCE(jsonb_agg(pts.e ORDER BY pts.d DESC), '[]'::jsonb)
  FROM pts, anchor
  WHERE pts.d > cutoff OR pts.d = anchor.d;
$$ LANGUAGE sql IMMUTABLE;

------------------------------------------------------------------
-- snapshot_prices_range : called by the daily cron after upserting the
-- current prices, once per slice of product_ids. Reads each row's current
-- market price (Holofoil → Normal → Reverse Holofoil), and adds a point for
-- today only if it differs from the newest stored point. Also compacts old
-- one-a-day rows and drops points past the 365-day window. A row is written
-- only when its history actually changes, so most rows are left alone.
--
-- Sliced because one UPDATE over the whole table outgrew PostgREST's
-- statement timeout once the JP catalogue roughly doubled the row count.
-- Each call is its own statement, so each gets its own timeout.
------------------------------------------------------------------
CREATE OR REPLACE FUNCTION snapshot_prices_range(from_id BIGINT, to_id BIGINT)
RETURNS INT AS $$
DECLARE
  today_date TEXT := to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD');
  cutoff DATE := (NOW() AT TIME ZONE 'UTC')::date - 365;
  rows_affected INT;
BEGIN
  -- MATERIALIZED so `base` is computed once per row; inlined, Postgres
  -- re-ran the compaction for every reference to it below.
  WITH cur AS MATERIALIZED (
    SELECT cp.product_id,
           COALESCE(
             (cp.prices->'Holofoil'->>'market')::numeric,
             (cp.prices->'Normal'->>'market')::numeric,
             (cp.prices->'Reverse Holofoil'->>'market')::numeric
           ) AS market,
           -- Today's point is decided afresh, so a rerun never duplicates it.
           compact_price_history(COALESCE(
             (SELECT jsonb_agg(e) FROM jsonb_array_elements(cp.history) e
              WHERE e->>'date' <> today_date),
             '[]'::jsonb
           )) AS base
    FROM card_prices cp
    WHERE cp.product_id BETWEEN from_id AND to_id
  ),
  next AS (
    SELECT product_id,
           trim_price_history(
             CASE
               WHEN market IS NOT NULL
                    AND (base->0->>'market')::numeric IS DISTINCT FROM market
                 THEN jsonb_build_array(jsonb_build_object('date', today_date, 'market', market)) || base
               WHEN market IS NULL
                    AND jsonb_array_length(base) > 0
                    AND base->0->'market' <> 'null'::jsonb
                 THEN jsonb_build_array(jsonb_build_object('date', today_date, 'market', NULL)) || base
               ELSE base
             END,
             cutoff
           ) AS history
    FROM cur
  )
  UPDATE card_prices cp
  SET history = n.history
  FROM next n
  WHERE cp.product_id = n.product_id
    AND cp.history IS DISTINCT FROM n.history;

  GET DIAGNOSTICS rows_affected = ROW_COUNT;
  RETURN rows_affected;
END;
$$ LANGUAGE plpgsql;

------------------------------------------------------------------
-- merge_price_history : used once by scripts/backfill-price-history.mjs.
-- `payload` is [{ "product_id": 123, "history": [{ "date", "market" }, ...] }].
-- Adds only dates a row doesn't already have, so a nightly snapshot is never
-- overwritten, and running it twice changes nothing. Rows missing from
-- card_prices are ignored. Returns how many rows gained at least one point.
------------------------------------------------------------------
CREATE OR REPLACE FUNCTION merge_price_history(payload JSONB)
RETURNS INT AS $$
DECLARE
  rows_affected INT;
BEGIN
  WITH incoming AS (
    SELECT (r->>'product_id')::bigint AS product_id, r->'history' AS history
    FROM jsonb_array_elements(payload) r
  ),
  merged AS (
    SELECT cp.product_id,
           (SELECT jsonb_agg(elem ORDER BY (elem->>'date') DESC)
            FROM (
              SELECT elem FROM jsonb_array_elements(cp.history) elem
              UNION ALL
              SELECT n FROM jsonb_array_elements(i.history) n
              WHERE NOT EXISTS (
                SELECT 1 FROM jsonb_array_elements(cp.history) e
                WHERE e->>'date' = n->>'date'
              )
            ) all_points) AS history,
           jsonb_array_length(cp.history) AS old_len
    FROM card_prices cp
    JOIN incoming i ON i.product_id = cp.product_id
  )
  UPDATE card_prices cp
  -- Compacted, so backfilled days keep the change-only shape.
  SET history = compact_price_history(m.history)
  FROM merged m
  WHERE cp.product_id = m.product_id
    AND jsonb_array_length(m.history) > m.old_len;

  GET DIAGNOSTICS rows_affected = ROW_COUNT;
  RETURN rows_affected;
END;
$$ LANGUAGE plpgsql;

-- Runs as the caller, so RLS already stops anyone but the service role
-- writing; this keeps the anon and signed-in roles from calling it at all.
REVOKE EXECUTE ON FUNCTION merge_price_history(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION merge_price_history(JSONB) TO service_role;

------------------------------------------------------------------
-- price_backfill_days : which archive days the backfill has done, so the
-- scheduled workflow (.github/workflows/backfill-price-history.yml) can do
-- a few each run and stop once all are done. RLS on with no policies:
-- only the service role reads or writes it.
------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS price_backfill_days (
  date    DATE PRIMARY KEY,
  missing BOOLEAN NOT NULL DEFAULT false, -- TCGCSV had no archive that day
  done_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE price_backfill_days ENABLE ROW LEVEL SECURITY;

-- Database size in MB, so the workflow pauses before the plan's limit.
CREATE OR REPLACE FUNCTION price_backfill_db_mb()
RETURNS INT AS $$
  SELECT (pg_database_size(current_database()) / 1048576)::int;
$$ LANGUAGE sql STABLE;
REVOKE EXECUTE ON FUNCTION price_backfill_db_mb() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION price_backfill_db_mb() TO service_role;

-- Whole-table form, kept for running by hand from the SQL editor (which
-- has no PostgREST timeout). The cron calls snapshot_prices_range.
CREATE OR REPLACE FUNCTION snapshot_prices_today()
RETURNS INT AS $$
BEGIN
  RETURN snapshot_prices_range(-9223372036854775808, 9223372036854775807);
END;
$$ LANGUAGE plpgsql;

------------------------------------------------------------------
-- search_catalog : trigram-ranked, paginated fuzzy search with
-- optional set / rarity filters and configurable sort.
--
-- Powers the collection's add-card UI and the scanner's manual retry.
--
-- Args:
--   q             : the user's name query (≥ 2 chars), or '' to browse
--                   pure by filters (set/rarity required in that case)
--   page          : 0-indexed page
--   page_size     : rows per page
--   lang          : 'EN' / 'JP' / 'ALL'
--   set_match     : optional substring to match against group_name
--   rarity_match  : optional substring to match against rarity
--   sort_by       : 'best' (default ranking), 'name', 'price_asc',
--                   'price_desc'
--
-- Ranking when sort_by = 'best':
--   1. Prefer prefix matches ("Charizard%" beats "Stage 1 Charizard")
--   2. Then by trigram similarity
--   3. Then by market price DESC — TCGCSV has no popularity field, but
--      in the TCG market expensive cards ARE the popular ones (SIR, ex,
--      VMAX, vintage chase). Cards with no price float to the bottom.
--   4. Tiebreak alphabetically
------------------------------------------------------------------
CREATE OR REPLACE FUNCTION search_catalog(
  q             TEXT,
  page          INT  DEFAULT 0,
  page_size     INT  DEFAULT 28,
  lang          TEXT DEFAULT 'EN',
  set_match     TEXT DEFAULT NULL,
  rarity_match  TEXT DEFAULT NULL,
  sort_by       TEXT DEFAULT 'best'
)
RETURNS TABLE (
  product_id  BIGINT,
  name        TEXT,
  group_name  TEXT,
  number      TEXT,
  rarity      TEXT,
  image_url   TEXT,
  language    TEXT,
  prices      JSONB,
  total_count BIGINT
) AS $$
DECLARE
  q_trimmed   TEXT := trim(q);
  has_query   BOOLEAN := char_length(q_trimmed) >= 2;
  has_filter  BOOLEAN := set_match IS NOT NULL OR rarity_match IS NOT NULL;
BEGIN
  -- Require either a usable name query or at least one filter.
  IF NOT has_query AND NOT has_filter THEN
    RETURN;
  END IF;
  -- Reject a 1-character name query (too noisy) unless filters narrow it.
  IF char_length(q_trimmed) BETWEEN 1 AND 1 AND NOT has_filter THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH filtered AS (
    SELECT
      c.product_id,
      c.name,
      c.group_name,
      c.number,
      c.rarity,
      c.image_url,
      c.language,
      p.prices,
      CASE
        WHEN NOT has_query THEN 0
        WHEN c.name ILIKE q_trimmed || '%' THEN 0
        ELSE 1
      END AS prefix_rank,
      CASE WHEN has_query THEN similarity(c.name, q_trimmed) ELSE 0::real END AS sim,
      -- Best market price (Holofoil → Normal → Reverse Holofoil) — used
      -- when the caller wants price-based sorting.
      COALESCE(
        (p.prices->'Holofoil'->>'market')::numeric,
        (p.prices->'Normal'->>'market')::numeric,
        (p.prices->'Reverse Holofoil'->>'market')::numeric
      ) AS market_price,
      c.released_on
    FROM cards_catalog c
    LEFT JOIN card_prices p ON p.product_id = c.product_id
    WHERE (NOT has_query OR c.name ILIKE '%' || q_trimmed || '%')
      AND (lang = 'ALL' OR c.language = lang)
      AND (set_match    IS NULL OR c.group_name ILIKE '%' || set_match    || '%')
      AND (rarity_match IS NULL OR c.rarity     ILIKE '%' || rarity_match || '%')
  ),
  with_count AS (
    SELECT *, COUNT(*) OVER () AS total_count FROM filtered
  )
  SELECT
    wc.product_id,
    wc.name,
    wc.group_name,
    wc.number,
    wc.rarity,
    wc.image_url,
    wc.language,
    wc.prices,
    wc.total_count
  FROM with_count wc
  ORDER BY
    -- Each ORDER BY arm only takes effect when sort_by matches; the
    -- others reduce to NULL and don't influence ordering.
    --
    -- "Best": prefix → similarity → popularity (price desc) → name.
    -- Popularity proxy means a search for "pikachu" surfaces high-value
    -- chase prints (VMAX, SIR, Illustrator promo) before cheap commons.
    CASE WHEN sort_by = 'best'       THEN wc.prefix_rank   END ASC NULLS LAST,
    CASE WHEN sort_by = 'best'       THEN wc.sim           END DESC NULLS LAST,
    CASE WHEN sort_by = 'best'       THEN wc.market_price  END DESC NULLS LAST,
    CASE WHEN sort_by = 'price_asc'  THEN wc.market_price  END ASC  NULLS LAST,
    CASE WHEN sort_by = 'price_desc' THEN wc.market_price  END DESC NULLS LAST,
    -- "Newest": newest set first, undated sets last; within a set the chase
    -- cards first, as Best does.
    CASE WHEN sort_by = 'newest'     THEN wc.released_on   END DESC NULLS LAST,
    CASE WHEN sort_by = 'newest'     THEN wc.market_price  END DESC NULLS LAST,
    wc.name ASC
  LIMIT page_size OFFSET page * page_size;
END;
$$ LANGUAGE plpgsql STABLE;

------------------------------------------------------------------
-- list_sets / list_rarities : populate dropdowns in the search UI.
------------------------------------------------------------------
CREATE OR REPLACE FUNCTION list_sets(lang TEXT DEFAULT 'EN')
RETURNS TABLE (group_name TEXT, card_count BIGINT) AS $$
  SELECT c.group_name, COUNT(*)::BIGINT AS card_count
  FROM cards_catalog c
  WHERE c.group_name IS NOT NULL
    AND c.group_name <> ''
    AND (lang = 'ALL' OR c.language = lang)
  GROUP BY c.group_name
  ORDER BY c.group_name ASC;
$$ LANGUAGE SQL STABLE;

CREATE OR REPLACE FUNCTION list_rarities(lang TEXT DEFAULT 'EN')
RETURNS TABLE (rarity TEXT, card_count BIGINT) AS $$
  SELECT c.rarity, COUNT(*)::BIGINT AS card_count
  FROM cards_catalog c
  WHERE c.rarity IS NOT NULL
    AND c.rarity <> ''
    AND (lang = 'ALL' OR c.language = lang)
  GROUP BY c.rarity
  ORDER BY c.rarity ASC;
$$ LANGUAGE SQL STABLE;

------------------------------------------------------------------
-- card_price_sources : prices from somewhere other than TCGPlayer
------------------------------------------------------------------
-- A second opinion, kept apart from card_prices on purpose.
--
-- card_prices.prices is a map of TCGPlayer SUB-TYPES, and the reader falls
-- back to "any key with a market value". Putting a Cardmarket figure in there
-- would see it picked up as a sub-type and converted as though it were USD —
-- a European price quoted as an American one, silently. They are different
-- markets, not two readings of one number, so they get different rows.
--
-- Scarce cards are the reason this exists: TCGPlayer publishes a market price
-- from recent sales, and a card that barely trades has none. 34 of 61 Gold
-- Stars have no TCGPlayer price; Cardmarket prices the EX Deoxys Rayquaza at
-- around EUR 2420.
CREATE TABLE IF NOT EXISTS card_price_sources (
  product_id  BIGINT NOT NULL REFERENCES cards_catalog(product_id) ON DELETE CASCADE,
  source      TEXT   NOT NULL,             -- 'cardmarket'
  currency    TEXT   NOT NULL,             -- ISO 4217, e.g. 'EUR'
  market      NUMERIC,                     -- headline figure, source currency
  low         NUMERIC,
  high        NUMERIC,
  -- Everything the source returned, so a figure can be re-derived later
  -- without re-fetching.
  raw         JSONB NOT NULL DEFAULT '{}'::jsonb,
  fetched_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (product_id, source)
);

CREATE INDEX IF NOT EXISTS card_price_sources_product_idx
  ON card_price_sources (product_id);

DROP TRIGGER IF EXISTS card_price_sources_touch ON card_price_sources;
CREATE TRIGGER card_price_sources_touch
  BEFORE UPDATE ON card_price_sources
  FOR EACH ROW
  EXECUTE FUNCTION touch_updated_at();

ALTER TABLE card_price_sources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "price sources public read" ON card_price_sources;
CREATE POLICY "price sources public read"
  ON card_price_sources FOR SELECT
  USING (true);

------------------------------------------------------------------
-- Server-only reads (keep LAST: it must run after every function above)
-- The Dex reads through /api/dex with the service key, so the public anon key
-- reads nothing. Same block as supabase/lock-anon-reads.sql; see that file.
------------------------------------------------------------------
REVOKE SELECT ON cards_catalog, card_prices, card_price_sources FROM anon, authenticated;

DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('search_catalog', 'list_sets', 'list_rarities')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;
