// The catalogue's set and rarity lists, served and cached by the server.
//
// WHY NOT STRAIGHT FROM THE BROWSER
// list_sets / list_rarities aggregate all ~63k catalogue rows. Called with the
// public anon key they hit Supabase's short anon statement timeout and fail
// with 57014 "canceling statement due to statement timeout". The search parser
// needs these lists to know that "151" or "ssp" is a set, so when they failed
// silently, "charizard 151" quietly became a search for a Charizard numbered
// 151 and found nothing. The service role has a longer timeout, and the lists
// only change when the nightly seed runs, so they are fetched here once and
// held for hours.
//
//   GET /api/catalog/facets?kind=sets|rarities&lang=EN|JP|ALL

import type { H3Event } from "h3";
import { supabaseKeyHeaders } from "~/shared/supabase-key";

const TTL_MS = 6 * 60 * 60 * 1000;

type Kind = "sets" | "rarities";
type Lang = "EN" | "JP" | "ALL";
interface Facet {
  name: string;
  count: number;
}

// Each Netlify function instance starts with an empty cache, so on its own the
// in-memory cache above only helps warm instances, and a visitor who lands on a
// cold one waits for four whole-catalogue aggregates before their first Dex
// search runs. Netlify's durable CDN cache holds the answer across instances
// and deploys, so nearly every visitor gets it from the edge.
const cacheHeaders = (event: H3Event) => {
  setHeader(event, "Cache-Control", "public, max-age=3600");
  setHeader(
    event,
    "Netlify-CDN-Cache-Control",
    "public, durable, s-maxage=21600, stale-while-revalidate=86400",
  );
};

const cache = new Map<string, { at: number; data: Facet[] }>();
const inflight = new Map<string, Promise<Facet[]>>();

const fetchFacets = async (kind: Kind, lang: Lang): Promise<Facet[]> => {
  const config = useRuntimeConfig();
  const url =
    (config.supabaseUrl as string) ||
    (config.public.supabaseUrl as string) ||
    process.env.NUXT_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    "";
  const key =
    (config.supabaseServiceKey as string) ||
    process.env.NUXT_SUPABASE_SERVICE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    "";
  if (!url || !key) throw new Error("Supabase service credentials are not configured");

  const fn = kind === "sets" ? "list_sets" : "list_rarities";
  const rows = await $fetch<any[]>(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: supabaseKeyHeaders(key),
    body: { lang },
    timeout: 30_000,
  });
  return (rows ?? []).map((r) => ({
    name: kind === "sets" ? r.group_name : r.rarity,
    count: Number(r.card_count),
  }));
};

export default defineEventHandler(async (event) => {
  const q = getQuery(event);
  const kind: Kind = q.kind === "rarities" ? "rarities" : "sets";
  const lang: Lang = q.lang === "JP" ? "JP" : q.lang === "ALL" ? "ALL" : "EN";
  const cacheKey = `${kind}:${lang}`;

  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL_MS) {
    cacheHeaders(event);
    return hit.data;
  }

  // One upstream call per key, however many visitors arrive at once.
  let pending = inflight.get(cacheKey);
  if (!pending) {
    pending = fetchFacets(kind, lang).finally(() => inflight.delete(cacheKey));
    inflight.set(cacheKey, pending);
  }

  try {
    const data = await pending;
    // Never cache an empty list: that is a failure shape, and caching it would
    // switch set and rarity parsing off for six hours.
    if (data.length) {
      cache.set(cacheKey, { at: Date.now(), data });
      cacheHeaders(event);
    }
    return data;
  } catch (e: any) {
    // Stale beats empty: an old set list still parses "151" correctly.
    if (hit) return hit.data;
    throw createError({
      statusCode: 502,
      message: `Couldn't load catalogue ${kind}: ${e?.message || e}`,
    });
  }
});
