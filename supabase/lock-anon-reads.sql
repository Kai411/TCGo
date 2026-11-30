-- Lock the Dex tables to the server only.
--
-- The site's Dex now reads through our own /api/dex proxy with the service key
-- (server/api/dex/rest/v1/[...path].ts), so the public anon key, which ships in
-- every page, no longer needs to read anything. Revoking it stops anyone from
-- copying the whole catalogue, prices and price history straight from Supabase.
--
-- Run ONLY after the site has redeployed with the proxy, or the Dex goes blank.
-- Safe to run again. Re-run it after any schema change that creates a NEW
-- function (a changed argument list counts): Supabase grants new functions to
-- anon by default. The same block sits at the end of schema.sql.
--
-- Undo (back to browser reads): GRANT SELECT ON cards_catalog, card_prices,
-- card_price_sources TO anon, authenticated; and GRANT EXECUTE on the three
-- functions to anon, authenticated.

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

-- Check: both should say false.
SELECT has_table_privilege('anon', 'card_prices', 'SELECT') AS anon_reads_prices,
       has_table_privilege('anon', 'cards_catalog', 'SELECT') AS anon_reads_catalog;
