// Pure pieces of the shop + auctions filters, shared by both pages so the two
// filter panels can't drift apart (labels, sort order, game counts).
// Stateful filter logic lives in composables/useListingFilters.ts.

export type ListingKind = "card" | "auction";

export type SortKey =
  | "newest"
  | "price-asc"
  | "price-desc"
  | "ending-soon"
  | "most-bids"
  | "most-viewed";

export interface SortOption {
  value: SortKey;
  /** Full label for the sort list. */
  label: string;
  /** Short label for the phone Sort button, so the row fits at 360px. */
  short: string;
}

const SORTS: Record<SortKey, SortOption> = {
  newest: { value: "newest", label: "Newest", short: "Newest" },
  "price-asc": { value: "price-asc", label: "Price: low to high", short: "Lowest price" },
  "price-desc": { value: "price-desc", label: "Price: high to low", short: "Highest price" },
  "most-viewed": { value: "most-viewed", label: "Most viewed", short: "Most viewed" },
  "ending-soon": { value: "ending-soon", label: "Ending soon", short: "Ending soon" },
  "most-bids": { value: "most-bids", label: "Most bids", short: "Most bids" },
};

/** Sort choices per page, each page's default first. */
export const sortOptionsFor = (kind: ListingKind): SortOption[] =>
  (kind === "auction"
    ? (["ending-soon", "newest", "most-bids", "price-asc", "price-desc", "most-viewed"] as const)
    : (["newest", "price-asc", "price-desc", "most-viewed"] as const)
  ).map((k) => SORTS[k]);

export const STATUS_OPTIONS = [
  { value: "live", label: "Live" },
  { value: "ended", label: "Ended" },
] as const;

export const TIME_LEFT_OPTIONS = [
  { value: "ending-soon", label: "Under 1h" },
  { value: "today", label: "Today" },
  { value: "longer", label: "Later" },
] as const;

/** A listing with no tcgType is Pokemon. */
export const gameOf = (item: { tcgType?: string }) => item.tcgType || "Pokemon";

/** "All" first, then each game present, most listings first. */
export const countByGame = (
  items: { tcgType?: string }[],
): { type: string; count: number }[] => {
  const counts = new Map<string, number>();
  for (const item of items) {
    const g = gameOf(item);
    counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  const games = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => ({ type, count }));
  return [{ type: "All", count: items.length }, ...games];
};

/**
 * Min and max as typed, ordered: someone who types 50 then 10 means
 * "between 10 and 50", not "nothing".
 */
export const priceBounds = (
  min: number | null,
  max: number | null,
): { lo: number | null; hi: number | null } =>
  min != null && max != null && min > max
    ? { lo: max, hi: min }
    : { lo: min, hi: max };

/** Chip label for an active price filter. */
export const priceRangeLabel = (min: number | null, max: number | null) => {
  const { lo, hi } = priceBounds(min, max);
  if (hi == null) return `RM ${lo ?? 0}+`;
  if (lo == null) return `Up to RM ${hi}`;
  return `RM ${lo}–${hi}`;
};

/** "NM" from "Near Mint (NM)". */
export const shortCondition = (c: string) => c.match(/\(([^)]+)\)/)?.[1] ?? c;
