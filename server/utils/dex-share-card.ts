/**
 * One Dex card, as a shared link needs it: name, set, rarity, art and the
 * MYR price, read on the server straight from Supabase's REST API with the
 * service key. The anon key has no read access to the card tables once
 * supabase/lock-anon-reads.sql has run (see shared/dex-proxy.ts).
 *
 * Price rule as on the page: TCGPlayer whenever it has a price, the second
 * source (card_price_sources) only when it has none, never blended.
 */
import { pickUsdPrice } from "~/shared/price-pick";
import type { DexShareCard } from "~/shared/dex-share";
import { supabaseKeyHeaders } from "~/shared/supabase-key";

export interface DexShareRow extends DexShareCard {
  productId: number;
  imageUrl: string | null;
}

const cache = new Map<number, { at: number; row: DexShareRow | null }>();
const TTL_MS = 30 * 60 * 1000;

const supabase = () => {
  const config = useRuntimeConfig();
  const url = (config.public.supabaseUrl as string) || (config.supabaseUrl as string) || "";
  const key =
    (config.supabaseServiceKey as string) || (config.public.supabaseAnonKey as string) || "";
  return url && key ? { url, key } : null;
};

const rate = async (path: "/api/fx/usd-myr" | "/api/fx/eur-myr", fallback: number) => {
  try {
    const res = await $fetch<{ rate: number }>(path);
    return res?.rate > 0 ? res.rate : fallback;
  } catch {
    return fallback;
  }
};

const round = (n: number) => Math.round(n * 100) / 100;

const load = async (productId: number): Promise<DexShareRow | null> => {
  const db = supabase();
  if (!db) return null;
  const headers = supabaseKeyHeaders(db.key);

  const rows = await $fetch<any[]>(`${db.url}/rest/v1/cards_catalog`, {
    headers,
    query: {
      select: "product_id,name,group_name,number,rarity,image_url,card_prices(prices)",
      product_id: `eq.${productId}`,
      limit: 1,
    },
    timeout: 4000,
  });
  const row = rows?.[0];
  if (!row) return null;

  const prices = Array.isArray(row.card_prices)
    ? row.card_prices[0]?.prices
    : row.card_prices?.prices;
  const usd = pickUsdPrice(prices);
  let priceMyr: number | null = usd ? round(usd.market * (await rate("/api/fx/usd-myr", 4.7))) : null;

  if (priceMyr == null) {
    try {
      const second = await $fetch<any[]>(`${db.url}/rest/v1/card_price_sources`, {
        headers,
        query: {
          select: "currency,market",
          product_id: `eq.${productId}`,
          order: "market.desc",
          limit: 1,
        },
        timeout: 3000,
      });
      const s = second?.[0];
      if (s?.market != null) {
        const fx = s.currency === "EUR" ? await rate("/api/fx/eur-myr", 5.1) : await rate("/api/fx/usd-myr", 4.7);
        priceMyr = round(Number(s.market) * fx);
      }
    } catch {
      // No second source: the link just goes without a price.
    }
  }

  return {
    productId: row.product_id,
    name: row.name ?? "",
    number: row.number ?? null,
    setName: row.group_name ?? null,
    rarity: row.rarity ?? null,
    imageUrl: row.image_url ?? null,
    priceMyr,
  };
};

/**
 * Just the card's art URL, for the preview image route: one small query,
 * no exchange rates or second-source price, which the picture doesn't need.
 * Reuses the full row when the tags page already loaded it.
 */
const artCache = new Map<number, { at: number; url: string | null }>();
export const fetchDexCardArt = async (productId: number): Promise<string | null> => {
  const full = cache.get(productId);
  if (full && Date.now() - full.at < TTL_MS) return full.row?.imageUrl ?? null;
  const hit = artCache.get(productId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.url;
  const db = supabase();
  if (!db) return null;
  const rows = await $fetch<any[]>(`${db.url}/rest/v1/cards_catalog`, {
    headers: { apikey: db.key, Authorization: `Bearer ${db.key}` },
    query: { select: "image_url", product_id: `eq.${productId}`, limit: 1 },
    timeout: 4000,
  });
  const url: string | null = rows?.[0]?.image_url ?? null;
  artCache.set(productId, { at: Date.now(), url });
  if (artCache.size > 500) artCache.delete(artCache.keys().next().value!);
  return url;
};

export const fetchDexShareCard = async (productId: number): Promise<DexShareRow | null> => {
  const hit = cache.get(productId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.row;
  const row = await load(productId);
  cache.set(productId, { at: Date.now(), row });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return row;
};
