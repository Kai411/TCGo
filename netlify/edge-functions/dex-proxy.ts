// The Dex proxy (/api/dex/*), run at Netlify's edge, plus its per-IP rate limit.
//
// WHY AT THE EDGE
// Netlify's server functions run in Ohio on our plan; the catalogue lives in
// Supabase in Singapore. Through server/api/dex every Dex call crossed the
// Pacific twice (Malaysia → Ohio → Singapore and back), and a search makes two
// such calls in a row (search_catalog, then card_price_sources), so search went
// from snappy to seconds when the proxy landed. Edge functions run at the PoP
// nearest the visitor, so the trip is Malaysia → Singapore edge → Supabase.
//
// Same checks as the server route (shared/dex-proxy.ts), same upstream request,
// same response headers. server/api/dex/rest/v1/[...path].ts stays as the
// fallback: `npm run dev` doesn't run edge functions, and if the Supabase
// variables aren't visible here this hands the request on to it.
//
// RATE LIMIT
// Netlify counts requests per IP at its edge and answers 429 once an IP passes
// the limit (the Free plan allows two such rules per site; the other is
// rate-limit-open-api.ts). 120 a minute is well above a person browsing (a Dex
// page or card page makes 2 to 6 calls) and, with the page and id-list caps in
// shared/dex-proxy.ts, keeps one IP to roughly 6,000 cards a minute. Phone
// networks put many people behind one IP, so raise this before launch traffic
// if 429s show up.

import { checkRpc, checkTableRead, looksLikeOurPage } from "../../shared/dex-proxy.ts";
import { supabaseKeyHeaders } from "../../shared/supabase-key.ts";

declare const Netlify: { env: { get(name: string): string | undefined } };

const env = (...names: string[]) => {
  for (const n of names) {
    const v = Netlify.env.get(n);
    if (v) return v;
  }
  return "";
};

const ALLOWED_PREFER = /^(count=(exact|planned|estimated)|return=representation)$/;

const fail = (status: number, message: string) =>
  new Response(JSON.stringify({ statusCode: status, message }), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export default async (request: Request, context: { next: () => Promise<Response> }) => {
  const url = env("NUXT_SUPABASE_URL", "NUXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL").replace(/\/+$/, "");
  const key = env("NUXT_SUPABASE_SERVICE_KEY", "SUPABASE_SERVICE_KEY");
  // Variables not scoped to edge functions: let the server route answer.
  if (!url || !key) return context.next();

  const method = request.method;
  const reqUrl = new URL(request.url);
  const path = reqUrl.pathname.replace(/^\/api\/dex\/rest\/v1\/?/, "");
  const query = reqUrl.search.replace(/^\?/, "");

  if (
    !looksLikeOurPage({
      userAgent: request.headers.get("user-agent"),
      secFetchSite: request.headers.get("sec-fetch-site"),
    })
  ) {
    return fail(403, "Not available");
  }

  const rpcMatch = path.match(/^rpc\/([a-z_]+)$/);
  let body: unknown;
  if (rpcMatch) {
    if (method !== "POST") return fail(405, "POST only");
    body = await request.json().catch(() => undefined);
    const check = checkRpc(rpcMatch[1]!, body);
    if (!check.ok) return fail(check.status, check.reason);
  } else {
    if (method !== "GET" && method !== "HEAD") return fail(405, "Read only");
    if (!/^[a-z_]+$/.test(path)) return fail(404, "Not found");
    const check = checkTableRead(path, new URLSearchParams(query));
    if (!check.ok) return fail(check.status, check.reason);
  }

  const headers: Record<string, string> = { ...supabaseKeyHeaders(key) };
  const accept = request.headers.get("accept");
  if (accept && /^application\/(json|vnd\.pgrst\.object\+json)/.test(accept)) headers.accept = accept;
  const prefer = (request.headers.get("prefer") || "")
    .split(",")
    .map((p) => p.trim())
    .filter((p) => ALLOWED_PREFER.test(p));
  if (prefer.length) headers.prefer = prefer.join(", ");
  if (body !== undefined) headers["content-type"] = "application/json";

  const upstream = await fetch(`${url}/rest/v1/${path}${query ? `?${query}` : ""}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!upstream) return fail(502, "Dex is unavailable");

  const out = new Headers();
  for (const h of ["content-type", "content-range", "preference-applied"]) {
    const v = upstream.headers.get(h);
    if (v) out.set(h, v);
  }
  // A minute in the browser only, never the Netlify edge cache: it once served
  // one query's answer for another. Accept and Prefer change the shape.
  if (upstream.ok && method !== "POST") {
    out.set("cache-control", "private, max-age=60");
    out.set("vary", "Accept, Prefer");
  } else {
    out.set("cache-control", "no-store");
  }
  return new Response(method === "HEAD" ? null : upstream.body, { status: upstream.status, headers: out });
};

export const config = {
  path: "/api/dex/*",
  rateLimit: {
    windowLimit: 120,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
  },
};
