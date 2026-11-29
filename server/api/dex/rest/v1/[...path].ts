// The Dex's only way into Supabase.
//
// The browser's Supabase client points here (composables/useSupabase.ts), so
// useCardCatalog's queries are unchanged: same PostgREST URLs and bodies,
// served from our domain. Each request is checked against shared/dex-proxy.ts
// (known tables and functions, bounded pages, bounded id lists, no history in
// a browse, looks like our own page) and then forwarded with the service key,
// which never leaves the server. Netlify rate-limits /api/dex/* per IP before
// a request reaches this function (netlify/edge-functions/rate-limit-dex.ts).
//
//   GET  /api/dex/rest/v1/<table>?select=…   table reads
//   HEAD /api/dex/rest/v1/<table>?select=…   count-only reads
//   POST /api/dex/rest/v1/rpc/<function>      search_catalog, list_sets, list_rarities

import { checkRpc, checkTableRead, looksLikeOurPage } from "~/shared/dex-proxy";

const credentials = () => {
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
  return { url: url.replace(/\/+$/, ""), key };
};

// The only request headers PostgREST needs from the browser: Accept picks
// object vs array (.single()), Prefer asks for a row count.
const ALLOWED_PREFER = /^(count=(exact|planned|estimated)|return=representation)$/;
const forwardHeaders = (event: Parameters<typeof getHeader>[0]) => {
  const out: Record<string, string> = {};
  const accept = getHeader(event, "accept");
  if (accept && /^application\/(json|vnd\.pgrst\.object\+json)/.test(accept)) out.accept = accept;
  const prefer = (getHeader(event, "prefer") || "")
    .split(",")
    .map((p) => p.trim())
    .filter((p) => ALLOWED_PREFER.test(p));
  if (prefer.length) out.prefer = prefer.join(", ");
  return out;
};

export default defineEventHandler(async (event) => {
  const method = event.method;
  const path = String(getRouterParam(event, "path") || "");
  const query = event.path.includes("?") ? event.path.slice(event.path.indexOf("?") + 1) : "";
  const params = new URLSearchParams(query);

  if (
    !looksLikeOurPage({
      userAgent: getHeader(event, "user-agent"),
      secFetchSite: getHeader(event, "sec-fetch-site"),
    })
  ) {
    throw createError({ statusCode: 403, message: "Not available" });
  }

  const rpcMatch = path.match(/^rpc\/([a-z_]+)$/);
  let body: unknown;
  if (rpcMatch) {
    if (method !== "POST") throw createError({ statusCode: 405, message: "POST only" });
    body = await readBody(event).catch(() => undefined);
    const check = checkRpc(rpcMatch[1]!, body);
    if (!check.ok) throw createError({ statusCode: check.status, message: check.reason });
  } else {
    if (method !== "GET" && method !== "HEAD") {
      throw createError({ statusCode: 405, message: "Read only" });
    }
    if (!/^[a-z_]+$/.test(path)) throw createError({ statusCode: 404, message: "Not found" });
    const check = checkTableRead(path, params);
    if (!check.ok) throw createError({ statusCode: check.status, message: check.reason });
  }

  const { url, key } = credentials();
  if (!url || !key) {
    throw createError({ statusCode: 503, message: "Dex is not configured" });
  }

  const upstream = await fetch(`${url}/rest/v1/${path}${query ? `?${query}` : ""}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      ...forwardHeaders(event),
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);

  if (!upstream) throw createError({ statusCode: 502, message: "Dex is unavailable" });

  setResponseStatus(event, upstream.status);
  for (const h of ["content-type", "content-range", "preference-applied"]) {
    const v = upstream.headers.get(h);
    if (v) setResponseHeader(event, h, v);
  }
  // Catalogue and prices change once a night. A minute in the browser and a
  // few at Netlify's edge cuts repeat calls; Accept and Prefer change the
  // response shape, so the edge cache keys on them too.
  if (upstream.ok && method !== "POST") {
    setResponseHeader(event, "cache-control", "public, max-age=60");
    setResponseHeader(event, "netlify-cdn-cache-control", "public, s-maxage=300, stale-while-revalidate=600");
    setResponseHeader(event, "netlify-vary", "header=Accept|Prefer");
  } else {
    setResponseHeader(event, "cache-control", "no-store");
  }
  if (method === "HEAD") return null;
  return await upstream.text();
});
