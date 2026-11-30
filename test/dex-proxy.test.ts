import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkRpc,
  checkTableRead,
  looksLikeOurPage,
  MAX_HISTORY_ID_LIST,
  MAX_ID_LIST,
} from "../shared/dex-proxy.ts";

const q = (s: string) => new URLSearchParams(s);
const SEL = "select=product_id,name,group_name,number,rarity,image_url,language,card_prices(prices)";
const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1).join(",");

test("the Dex's own reads pass", () => {
  // search page (number search path), card page, collection batch, history, secondary price
  assert.ok(checkTableRead("cards_catalog", q(`${SEL}&number=ilike.12&offset=28&limit=28`)).ok);
  assert.ok(checkTableRead("cards_catalog", q(`${SEL}&product_id=eq.42`)).ok);
  assert.ok(checkTableRead("cards_catalog", q(`${SEL}&product_id=in.(${ids(MAX_ID_LIST)})`)).ok);
  assert.ok(checkTableRead("card_prices", q("select=history&product_id=eq.42")).ok);
  assert.ok(
    checkTableRead("card_prices", q(`select=product_id,history&product_id=in.(${ids(MAX_HISTORY_ID_LIST)})`)).ok,
  );
  assert.ok(
    checkTableRead(
      "card_price_sources",
      q("select=source,currency,market,low,high,fetched_at&product_id=eq.42&order=market.desc&limit=1"),
    ).ok,
  );
  assert.ok(checkTableRead("cards_catalog", q("select=product_id,name&name=ilike.*pika*&limit=40")).ok);
});

test("bulk dumps are refused", () => {
  assert.equal(checkTableRead("cards_catalog", q(SEL)).ok, false, "no limit");
  assert.equal(checkTableRead("cards_catalog", q("select=*&limit=10")).ok, false, "star");
  assert.equal(checkTableRead("cards_catalog", q(`${SEL}&limit=1000`)).ok, false, "big page");
  assert.equal(checkTableRead("cards_catalog", q(`${SEL}&limit=28&offset=5000`)).ok, false, "deep page");
  assert.equal(checkTableRead("card_prices", q("select=product_id,history&limit=50")).ok, false, "history browse");
  assert.equal(
    checkTableRead("card_prices", q(`select=history&product_id=in.(${ids(MAX_HISTORY_ID_LIST + 1)})`)).ok,
    false,
    "too many histories",
  );
  assert.equal(
    checkTableRead("cards_catalog", q(`select=product_id,card_prices(history)&product_id=in.(${ids(80)})`)).ok,
    false,
    "history embedded in a big id list",
  );
  assert.equal(checkTableRead("cards_catalog", q(`${SEL}&product_id=gt.0`)).ok, false, "range is not an id list");
  assert.equal(checkTableRead("cards_catalog", q("select=extended_data&product_id=eq.1")).ok, false);
  assert.equal(checkTableRead("price_backfill_days", q("select=day&limit=1")).ok, false, "other table");
  assert.equal(checkTableRead("cards_catalog", q(`${SEL}&limit=abc`)).ok, false);
});

test("search RPC is paged and bounded", () => {
  assert.ok(checkRpc("search_catalog", { q: "pikachu", page: 0, page_size: 28 }).ok);
  assert.ok(checkRpc("list_sets", { lang: "EN" }).ok);
  assert.equal(checkRpc("search_catalog", { q: "", page: 0, page_size: 5000 }).ok, false);
  assert.equal(checkRpc("search_catalog", { q: "", page: 500, page_size: 28 }).ok, false);
  assert.equal(checkRpc("merge_price_history", {}).ok, false);
});

test("bot check", () => {
  const chrome = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";
  assert.ok(looksLikeOurPage({ userAgent: chrome, secFetchSite: "same-origin" }));
  assert.ok(looksLikeOurPage({ userAgent: chrome, secFetchSite: null }), "old Safari sends none");
  assert.equal(looksLikeOurPage({ userAgent: chrome, secFetchSite: "cross-site" }), false);
  assert.equal(looksLikeOurPage({ userAgent: chrome, secFetchSite: "none" }), false);
  assert.equal(looksLikeOurPage({ userAgent: "curl/8.4.0", secFetchSite: null }), false);
  assert.equal(looksLikeOurPage({ userAgent: "python-requests/2.31", secFetchSite: null }), false);
  assert.equal(looksLikeOurPage({ userAgent: "Mozilla/5.0 HeadlessChrome/120", secFetchSite: "same-origin" }), false);
  assert.equal(looksLikeOurPage({ userAgent: "", secFetchSite: "same-origin" }), false);
});

test("Supabase key headers: Bearer only for legacy JWT keys", async () => {
  const { supabaseKeyHeaders } = await import("../shared/supabase-key.ts");
  assert.deepEqual(supabaseKeyHeaders("eyJabc"), { apikey: "eyJabc", Authorization: "Bearer eyJabc" });
  assert.deepEqual(supabaseKeyHeaders("sb_secret_xyz"), { apikey: "sb_secret_xyz" });
});
