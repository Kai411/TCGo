// What the Dex proxy (server/api/dex/rest/v1/[...path].ts) lets through.
//
// WHY A PROXY
// The Dex used to query Supabase straight from the browser with the public
// anon key. That key ships in every page, so anyone could copy it and pull the
// whole catalogue, every price and every price history in about a hundred
// requests, without touching tcgo.shop and with no per-visitor limit. The
// browser now talks to our own server in the same PostgREST shape, and only
// requests a real Dex screen makes are forwarded, with the service key. Once
// the anon role's read access is revoked (supabase/lock-anon-reads.sql), this
// is the only way in, and it sits behind Netlify's per-IP rate limit
// (netlify/edge-functions/rate-limit-dex.ts).
//
// The rules bound how much one request can return, so the rate limit bounds
// how fast one IP can copy the Dex. They do not make copying impossible: see
// the residual-risk note in docs/PROJECT_NOTES.md.
//
// Pure functions, so they can be tested without a Nuxt runtime.

export const DEX_TABLES = new Set(["cards_catalog", "card_prices", "card_price_sources"]);
export const DEX_RPCS = new Set(["search_catalog", "list_sets", "list_rarities"]);

/** Largest page a Dex screen asks for (search pages are 28, related cards 40). */
export const MAX_PAGE_ROWS = 60;
/** How deep paging may go. Nobody scrolls 70 pages of search results. */
export const MAX_DEPTH_ROWS = 2000;
/** Cards per id-list request (the collection page batches its cards). */
export const MAX_ID_LIST = 100;
/** Cards per id-list request when the full price history is asked for. */
export const MAX_HISTORY_ID_LIST = 50;

export type DexCheck = { ok: true } | { ok: false; status: number; reason: string };

const deny = (status: number, reason: string): DexCheck => ({ ok: false, status, reason });

const intParam = (v: string | null): number | null => {
  if (v == null || v === "") return null;
  if (!/^\d+$/.test(v)) return Number.NaN;
  return Number(v);
};

/** Size of a product_id filter: 1 for eq, n for in.(…), null when absent. */
const idFilterSize = (params: URLSearchParams): number | null => {
  const values = params.getAll("product_id");
  if (!values.length) return null;
  let smallest: number | null = null;
  for (const v of values) {
    let n: number | null = null;
    if (/^eq\.\d+$/.test(v)) n = 1;
    else {
      const m = v.match(/^in\.\(([\d,\s]*)\)$/);
      if (m) n = m[1]!.split(",").filter((s) => s.trim()).length;
    }
    // Any other operator (gt., not.in., …) doesn't pin down rows.
    if (n != null) smallest = smallest == null ? n : Math.min(smallest, n);
  }
  return smallest;
};

/**
 * Check a table read. `path` is the part after rest/v1/, `params` its query.
 */
export const checkTableRead = (table: string, params: URLSearchParams): DexCheck => {
  if (!DEX_TABLES.has(table)) return deny(404, "unknown table");

  const select = params.get("select") ?? "";
  if (!select || select.includes("*")) return deny(400, "select the columns you need");
  if (/extended_data/.test(select)) return deny(400, "column not available");
  const wantsHistory = /\bhistory\b/.test(select);

  const limit = intParam(params.get("limit"));
  const offset = intParam(params.get("offset"));
  if (Number.isNaN(limit) || Number.isNaN(offset)) return deny(400, "bad paging");

  const ids = idFilterSize(params);
  if (ids != null) {
    const cap = wantsHistory ? MAX_HISTORY_ID_LIST : MAX_ID_LIST;
    if (ids > cap) return deny(400, `at most ${cap} cards per request`);
    return { ok: true };
  }

  // No id filter: a search or browse. It must be a bounded page.
  if (limit == null) return deny(400, "a limit is required");
  if (limit > MAX_PAGE_ROWS) return deny(400, `at most ${MAX_PAGE_ROWS} rows per page`);
  if ((offset ?? 0) + limit > MAX_DEPTH_ROWS) return deny(400, "paged too deep");
  // History is only read per card, never in a browse.
  if (wantsHistory) return deny(400, "history is per card");
  return { ok: true };
};

/** Check an RPC call. */
export const checkRpc = (fn: string, body: unknown): DexCheck => {
  if (!DEX_RPCS.has(fn)) return deny(404, "unknown function");
  if (fn !== "search_catalog") return { ok: true };
  const b = (body ?? {}) as Record<string, unknown>;
  const size = Number(b.page_size ?? 28);
  const page = Number(b.page ?? 0);
  if (!Number.isInteger(size) || !Number.isInteger(page) || size < 1 || page < 0) {
    return deny(400, "bad paging");
  }
  if (size > MAX_PAGE_ROWS) return deny(400, `at most ${MAX_PAGE_ROWS} rows per page`);
  if ((page + 1) * size > MAX_DEPTH_ROWS) return deny(400, "paged too deep");
  return { ok: true };
};

// Tools scrapers reach for first. Anyone can fake a browser, so this is only
// a speed bump that stops the lazy copy-paste-into-a-script case.
const SCRIPT_UA =
  /curl|wget|python|httpx|aiohttp|scrapy|axios|node-fetch|undici|got\b|okhttp|java\/|go-http|libwww|perl|ruby|php|postman|insomnia|headless|phantom|puppeteer|playwright|selenium/i;

/**
 * True when the request looks like it came from a page on our own site.
 * Current browsers send Sec-Fetch-Site on fetch(); anything but same-origin
 * means another site's page or a typed-in URL. It is allowed to be missing,
 * since Safari before 16.4 never sends it.
 */
export const looksLikeOurPage = (headers: {
  userAgent?: string | null;
  secFetchSite?: string | null;
}): boolean => {
  const ua = headers.userAgent ?? "";
  if (!ua || !/^Mozilla\//.test(ua) || SCRIPT_UA.test(ua)) return false;
  const site = headers.secFetchSite;
  return site == null || site === "" || site === "same-origin";
};
