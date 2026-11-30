// Shared filter state for the shop + auctions index pages.
//
// Two callsites (cards and auctions) share rarity/variant/language/condition/
// set/price filters. Auctions also gets status and time-left buckets. Sort
// options per page, labels and game counts live in shared/listing-filters.ts.
//
// State is local to the composable instance — each callsite creates its
// own with `useListingFilters({...})` so the shop and auctions pages don't
// share selections.

import { compareEndingSoon } from "~/shared/auctions";
import { gameOf, priceBounds, type SortKey } from "~/shared/listing-filters";

export type { SortKey };

export type ProductTypeFilter = "Ungraded" | "Graded" | "Sealed";
export type StatusFilter = "live" | "ended";
export type TimeLeftBucket = "ending-soon" | "today" | "longer";
export interface FilterableItem {
  tcgType?: string;
  rarity?: string;
  variant?: string;
  language?: string;
  productType?: string;
  condition?: string;
  cardSet?: string;
  price?: number;
  currentPrice?: number;
  startingPrice?: number;
  createdAt?: number;
  endsAt?: number;
  bidCount?: number;
  viewCount?: number;
}

const inBucket = (
  endsAt: number | undefined,
  bucket: TimeLeftBucket,
  now: number,
) => {
  if (!endsAt) return false;
  const diff = endsAt - now;
  if (diff <= 0) return false;
  if (bucket === "ending-soon") return diff < 3_600_000;
  if (bucket === "today") return diff >= 3_600_000 && diff < 86_400_000;
  return diff >= 86_400_000;
};

export const useListingFilters = (options?: {
  defaultSort?: SortKey;
}) => {
  const rarities = ref<string[]>([]);
  const variants = ref<string[]>([]);
  const languages = ref<string[]>([]);
  const productTypes = ref<ProductTypeFilter[]>([]);
  const conditions = ref<string[]>([]);
  const setQuery = ref("");
  const priceMin = ref<number | null>(null);
  const priceMax = ref<number | null>(null);
  // Auction-only.
  const statuses = ref<StatusFilter[]>([]);
  const timeBuckets = ref<TimeLeftBucket[]>([]);
  // Sort.
  const sort = ref<SortKey>(options?.defaultSort ?? "newest");
  // Which game. "All" means no filter; a listing with no tcgType is Pokemon.
  const tcg = ref<string>("All");

  const activeCount = computed(() => {
    let n = 0;
    if (tcg.value !== "All") n++;
    if (rarities.value.length) n++;
    if (variants.value.length) n++;
    if (languages.value.length) n++;
    if (productTypes.value.length) n++;
    if (conditions.value.length) n++;
    if (setQuery.value.trim()) n++;
    if (priceMin.value != null || priceMax.value != null) n++;
    if (statuses.value.length) n++;
    if (timeBuckets.value.length) n++;
    return n;
  });

  const reset = () => {
    tcg.value = "All";
    rarities.value = [];
    variants.value = [];
    languages.value = [];
    productTypes.value = [];
    conditions.value = [];
    setQuery.value = "";
    priceMin.value = null;
    priceMax.value = null;
    statuses.value = [];
    timeBuckets.value = [];
  };

  const priceOf = (item: FilterableItem) =>
    item.price ?? item.currentPrice ?? item.startingPrice ?? 0;

  // `now` lets a page that ticks a clock re-run the live/ended and time-left
  // checks as auctions end; Date.now() alone isn't reactive.
  const matches = (item: FilterableItem, now: number = Date.now()): boolean => {
    if (tcg.value !== "All" && gameOf(item) !== tcg.value) return false;
    if (rarities.value.length && !rarities.value.includes(item.rarity ?? ""))
      return false;
    if (variants.value.length && !variants.value.includes(item.variant ?? ""))
      return false;
    if (
      languages.value.length &&
      !languages.value.includes(item.language ?? "EN")
    )
      return false;
    if (
      productTypes.value.length &&
      !productTypes.value.includes(
        (item.productType as ProductTypeFilter) ?? "Ungraded",
      )
    )
      return false;
    if (
      conditions.value.length &&
      !conditions.value.includes(item.condition ?? "")
    )
      return false;
    const q = setQuery.value.trim().toLowerCase();
    if (q && !(item.cardSet ?? "").toLowerCase().includes(q)) return false;
    const p = priceOf(item);
    const { lo, hi } = priceBounds(priceMin.value, priceMax.value);
    if (lo != null && p < lo) return false;
    if (hi != null && p > hi) return false;
    // Auction-only fields.
    if (statuses.value.length) {
      const live = (item.endsAt ?? 0) > now;
      const tag: StatusFilter = live ? "live" : "ended";
      if (!statuses.value.includes(tag)) return false;
    }
    if (timeBuckets.value.length) {
      const hit = timeBuckets.value.some((b) => inBucket(item.endsAt, b, now));
      if (!hit) return false;
    }
    return true;
  };

  const sortItems = <T extends FilterableItem>(items: T[], now: number): T[] => {
    const copy = [...items];
    switch (sort.value) {
      case "price-asc":
        return copy.sort((a, b) => priceOf(a) - priceOf(b));
      case "price-desc":
        return copy.sort((a, b) => priceOf(b) - priceOf(a));
      case "ending-soon":
        return copy.sort((a, b) => compareEndingSoon(a, b, now));
      case "most-bids":
        return copy.sort((a, b) => (b.bidCount ?? 0) - (a.bidCount ?? 0));
      case "most-viewed":
        return copy.sort(
          (a, b) =>
            (b.viewCount ?? 0) - (a.viewCount ?? 0) ||
            (b.createdAt ?? 0) - (a.createdAt ?? 0),
        );
      case "newest":
      default:
        return copy.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
    }
  };

  const apply = <T extends FilterableItem>(
    items: T[],
    now: number = Date.now(),
  ): T[] => sortItems(items.filter((item) => matches(item, now)), now);

  return {
    rarities,
    variants,
    languages,
    productTypes,
    conditions,
    setQuery,
    priceMin,
    priceMax,
    statuses,
    timeBuckets,
    sort,
    tcg,
    activeCount,
    reset,
    matches,
    apply,
  };
};

export type ListingFilters = ReturnType<typeof useListingFilters>;
