/**
 * Which TCGPlayer price a card shows, shared by the Dex pages (browser) and
 * the link-preview tags (server), so a shared link quotes the same number as
 * the page it opens.
 *
 * TCGPlayer publishes per-subtype prices. We prefer Holofoil, then Normal,
 * then Reverse Holofoil; a sealed product usually only has "Normal". If none
 * of those carry a market value, any subtype that does will do.
 */
export const SUBTYPE_PREFERENCE = [
  "Holofoil",
  "Normal",
  "Reverse Holofoil",
  "1st Edition Holofoil",
  "1st Edition Normal",
  "Unlimited Holofoil",
];

/** A TCGPlayer price block as published, in US dollars. */
export interface UsdPrice {
  subtype: string;
  market: number;
  low: number;
  high: number;
}

const fromBlock = (subtype: string, block: any): UsdPrice | null => {
  if (!block) return null;
  // Market only, never mid: mid is the middle of today's asking prices, not
  // sales, and the price chart (snapshot_prices_range) stores market alone.
  // Falling back to mid showed a headline the chart could not match and hid
  // the Cardmarket / Japanese backup price (kai 2026-12-04).
  const market = block.market ?? null;
  if (market == null) return null;
  return {
    subtype,
    market: Number(market),
    low: Number(block.low ?? market),
    high: Number(block.high ?? market),
  };
};

/** The best market price in card_prices.prices, or null if none is usable. */
export const pickUsdPrice = (
  prices: Record<string, any> | null | undefined,
): UsdPrice | null => {
  if (!prices || typeof prices !== "object") return null;
  for (const subtype of SUBTYPE_PREFERENCE) {
    const hit = fromBlock(subtype, prices[subtype]);
    if (hit) return hit;
  }
  for (const [subtype, block] of Object.entries(prices)) {
    const hit = fromBlock(subtype, block);
    if (hit) return hit;
  }
  return null;
};
