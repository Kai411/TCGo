// Browser-side Supabase client for the Dex's public reads (cards_catalog,
// card_prices, card_price_sources and the search/facet functions).
//
// It no longer talks to Supabase. It talks to our own /api/dex proxy in the
// same PostgREST shape (server/api/dex/rest/v1/[...path].ts), which checks
// each request, rate-limits per IP and forwards it with the service key. The
// public anon key used to sit in every page and let anyone copy the whole
// Dex straight from Supabase; see shared/dex-proxy.ts.
//
// Server-side scripts (seed/snapshot) use the service role key and create
// their own client directly.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let _client: SupabaseClient | null = null;

export const useSupabase = (): SupabaseClient => {
  if (_client) return _client;
  if (typeof window === "undefined") {
    throw new Error("The Dex client only runs in the browser");
  }
  // supabase-js insists on a key; the proxy ignores it.
  _client = createClient(`${window.location.origin}/api/dex`, "dex-proxy", {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return _client;
};
