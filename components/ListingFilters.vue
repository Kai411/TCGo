<template>
  <!-- ── SIDEBAR MODE (desktop rail) ────────────────────────────────── -->
  <template v-if="sidebar">
    <div>
      <div class="flex items-baseline justify-between gap-2 pb-3">
        <p class="text-sm font-bold text-ink dark:text-white">
          Filters
          <span
            v-if="resultCount != null"
            class="ml-1 text-micro font-medium text-ink-muted dark:text-zinc-400 tabular-nums"
          >{{ resultLabel }}</span>
        </p>
        <button
          v-if="filters.activeCount.value > 0"
          type="button"
          @click="filters.reset()"
          class="text-micro font-semibold text-ink-muted dark:text-zinc-400 hover:text-pokemon-red transition-colors"
        >
          Clear all
        </button>
      </div>

      <!-- Sort is always visible: it is the one control people reach for every
           visit, and it is a single short list. -->
      <section class="py-3 border-t border-black/[0.06] dark:border-white/[0.08]">
        <p class="sb-label">Sort</p>
        <div class="flex flex-col gap-0.5 mt-2">
          <button
            v-for="opt in sortOptions"
            :key="opt.value"
            type="button"
            @click="filters.sort.value = opt.value"
            :aria-pressed="filters.sort.value === opt.value"
            class="text-left text-label px-2.5 py-1.5 rounded-lg font-medium transition-colors"
            :class="
              filters.sort.value === opt.value
                ? 'bg-ink text-white dark:bg-white dark:text-ink'
                : 'text-ink-muted dark:text-zinc-400 hover:text-ink dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
            "
          >
            {{ opt.label }}
          </button>
        </div>
      </section>

      <!-- Game: always open, like Sort; a single short choice. -->
      <section
        v-if="showGame"
        class="py-3 border-t border-black/[0.06] dark:border-white/[0.08]"
      >
        <p class="sb-label">Game</p>
        <div class="mt-2">
          <ListingFilterOptions :filters="filters" group="game" :tcg-counts="tcgCounts" compact />
        </div>
      </section>

      <!-- Everything else collapses. A collapsed group still shows its active
           count so nothing hides silently. -->
      <FilterGroup
        v-for="g in groups"
        :key="g.id"
        :label="g.label"
        :count="g.count"
        :open="isOpen(g.id)"
        @toggle="toggleSection(g.id)"
      >
        <ListingFilterOptions :filters="filters" :group="g.id" compact />
      </FilterGroup>
    </div>
  </template>

  <!-- ── POPUP MODE (mobile only) ───────────────────────────────────── -->
  <template v-else>
    <div>
      <!-- Trigger row: Filters and Sort are separate because they answer
           different questions. Sort names its current order so the row says
           how the grid is arranged without opening anything. Both buttons
           stay 34px tall (kai's size) with the hit area grown to 44px. -->
      <div class="flex items-center gap-2 mb-2">
        <button
          type="button"
          @click="open = true"
          class="trigger"
          :class="filters.activeCount.value > 0 ? triggerOn : triggerOff"
          :aria-label="filters.activeCount.value > 0 ? `Filters, ${filters.activeCount.value} on` : 'Filters'"
        >
          <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="7" y1="12" x2="17" y2="12" />
            <line x1="10" y1="18" x2="14" y2="18" />
          </svg>
          Filters
          <span
            v-if="filters.activeCount.value > 0"
            class="inline-flex items-center justify-center min-w-[1.125rem] h-[1.125rem] px-1 rounded-full bg-pokemon-red text-white text-2xs font-bold tabular-nums"
            aria-hidden="true"
          >
            {{ filters.activeCount.value }}
          </span>
        </button>

        <button
          type="button"
          @click="sortOpen = true"
          class="trigger"
          :class="triggerOff"
          :aria-label="`Sort: ${currentSort.label}`"
        >
          <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M7 4v16M3 16l4 4 4-4" />
            <path d="M17 20V4M13 8l4-4 4 4" />
          </svg>
          {{ currentSort.short }}
          <svg class="w-2.5 h-2.5 opacity-50" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>

      <!-- Active filter chips, each removable, with Clear all at the end -->
      <div
        v-if="chips.length > 0"
        class="flex items-center gap-1.5 mb-3 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1"
      >
        <button
          v-for="chip in chips"
          :key="chip.id"
          type="button"
          @click="chip.remove"
          class="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-pokemon-red/10 text-pokemon-red"
          :aria-label="`Remove ${chip.label}`"
        >
          {{ chip.label }}
          <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
        <button
          type="button"
          @click="filters.reset()"
          class="shrink-0 px-2 py-1 text-xs font-semibold text-ink-muted dark:text-zinc-400 hover:text-pokemon-red"
        >
          Clear all
        </button>
      </div>

      <!-- Sort sheet: one tap picks and closes -->
      <BottomSheet v-model:open="sortOpen" title="Sort by">
        <ul class="-mx-5 pb-1">
          <li v-for="opt in sortOptions" :key="opt.value">
            <button
              type="button"
              @click="pickSort(opt.value)"
              class="w-full flex items-center justify-between gap-3 px-5 min-h-[48px] text-left text-body-ui transition-colors active:bg-black/[0.04] dark:active:bg-white/[0.06]"
              :class="filters.sort.value === opt.value ? 'font-semibold text-ink dark:text-white' : 'text-ink-muted dark:text-zinc-300'"
              :aria-pressed="filters.sort.value === opt.value"
            >
              {{ opt.label }}
              <svg v-if="filters.sort.value === opt.value" class="w-4 h-4 text-pokemon-red shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </button>
          </li>
        </ul>
      </BottomSheet>

      <!-- Filters sheet: the same groups as the desktop rail, all open. -->
      <BottomSheet v-model:open="open" title="Filters">
        <div class="space-y-5 pt-2 pb-4">
          <section v-if="showGame">
            <p class="mb-2 text-xs font-semibold text-ink-muted dark:text-zinc-400">Game</p>
            <ListingFilterOptions :filters="filters" group="game" :tcg-counts="tcgCounts" />
          </section>
          <section v-for="g in groups" :key="g.id">
            <p class="mb-2 text-xs font-semibold text-ink-muted dark:text-zinc-400">{{ g.label }}</p>
            <ListingFilterOptions :filters="filters" :group="g.id" />
          </section>
        </div>
        <template #footer>
          <div class="flex items-center justify-between gap-3">
            <button
              type="button"
              @click="filters.reset()"
              :disabled="filters.activeCount.value === 0"
              class="-ml-2 px-2 min-h-[44px] text-sm font-semibold text-ink-muted dark:text-zinc-400 disabled:opacity-40"
            >
              Clear all
            </button>
            <button
              type="button"
              @click="open = false"
              class="px-5 min-h-[44px] rounded-full bg-pokemon-red text-white text-sm font-bold tabular-nums active:scale-[0.97] transition-transform"
            >
              {{ showResultsLabel }}
            </button>
          </div>
        </template>
      </BottomSheet>
    </div>
  </template>
</template>

<script setup lang="ts">
import type { ListingFilters } from "~/composables/useListingFilters";
import {
  sortOptionsFor,
  priceRangeLabel,
  shortCondition,
  STATUS_OPTIONS,
  TIME_LEFT_OPTIONS,
  type ListingKind,
  type SortKey,
} from "~/shared/listing-filters";

/**
 * The filter panel for the shop and auctions grids. Both pages render the
 * same component in two modes: `sidebar` for the desktop rail, otherwise the
 * phone trigger row with its Sort and Filters sheets. Group contents come
 * from ListingFilterOptions in both modes, so options and labels match.
 */
const props = defineProps<{
  filters: ListingFilters;
  /** Which grid this filters: auctions add Status, Time left and their sorts. */
  kind?: ListingKind;
  sidebar?: boolean;
  /** Games present in the feed, with "All" first. Hidden when only one. */
  tcgCounts?: { type: string; count: number }[];
  /** How many items the current filters leave. */
  resultCount?: number;
}>();

const open = ref(false);
const sortOpen = ref(false);
const kind = computed<ListingKind>(() => props.kind ?? "card");
const noun = computed(() => kind.value);
const sortOptions = computed(() => sortOptionsFor(kind.value));
// "All" plus one game is no choice at all, so the group needs two games, or
// an active pick (restored from an earlier visit) that must stay visible.
const showGame = computed(
  () => (props.tcgCounts?.length ?? 0) > 2 || props.filters.tcg.value !== "All",
);

// Filters turns ink-filled while any are on, so the state reads at a glance.
const triggerOff =
  "border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-ink dark:text-white hover:bg-canvas-sunken dark:hover:bg-zinc-700";
const triggerOn =
  "border-ink dark:border-white bg-ink dark:bg-white text-white dark:text-ink";

const currentSort = computed(
  () => sortOptions.value.find((o) => o.value === props.filters.sort.value) ?? sortOptions.value[0]!,
);

const pickSort = (value: SortKey) => {
  props.filters.sort.value = value;
  sortOpen.value = false;
};

const plural = (n: number) => `${n.toLocaleString("en-MY")} ${n === 1 ? noun.value : `${noun.value}s`}`;
const resultLabel = computed(() => plural(props.resultCount ?? 0));
const showResultsLabel = computed(() => {
  const n = props.resultCount;
  if (n == null) return "Show results";
  if (n === 0) return `No ${noun.value}s match`;
  return `Show ${plural(n)}`;
});

// ── Collapsible rail groups ─────────────────────────────────────────────
// Only Price starts open. A group with an active selection auto-opens so a
// filter can never be applied-but-invisible.
const DEFAULT_OPEN = new Set(["price"]);
const manual = ref<Record<string, boolean>>({});

const groups = computed(() => {
  const f = props.filters;
  const all = [
    { id: "status", label: "Status", count: f.statuses.value.length, auctionOnly: true },
    { id: "time", label: "Time left", count: f.timeBuckets.value.length, auctionOnly: true },
    {
      id: "price",
      label: "Price (RM)",
      count: f.priceMin.value != null || f.priceMax.value != null ? 1 : 0,
      auctionOnly: false,
    },
    { id: "set", label: "Set", count: f.setQuery.value.trim() ? 1 : 0, auctionOnly: false },
    { id: "product", label: "Product", count: f.productTypes.value.length, auctionOnly: false },
    { id: "condition", label: "Condition", count: f.conditions.value.length, auctionOnly: false },
    { id: "language", label: "Language", count: f.languages.value.length, auctionOnly: false },
  ];
  return all.filter((g) => !g.auctionOnly || kind.value === "auction");
});

const isOpen = (id: string) => {
  if (id in manual.value) return manual.value[id]!;
  const g = groups.value.find((x) => x.id === id);
  return DEFAULT_OPEN.has(id) || (g?.count ?? 0) > 0;
};
const toggleSection = (id: string) => {
  manual.value = { ...manual.value, [id]: !isOpen(id) };
};

const labelOf = (opts: readonly { value: string; label: string }[], v: string) =>
  opts.find((o) => o.value === v)?.label ?? v;

const chips = computed(() => {
  const { filters } = props;
  const out: { id: string; label: string; remove: () => void }[] = [];
  if (filters.tcg.value !== "All") {
    out.push({ id: "tcg", label: filters.tcg.value, remove: () => (filters.tcg.value = "All") });
  }
  const push = (id: string, label: string, arr: { value: any[] }, v: any) =>
    out.push({
      id,
      label,
      remove: () => {
        const i = arr.value.indexOf(v);
        if (i >= 0) arr.value.splice(i, 1);
      },
    });
  filters.statuses.value.forEach((v) =>
    push(`s-${v}`, labelOf(STATUS_OPTIONS, v), filters.statuses, v),
  );
  filters.timeBuckets.value.forEach((v) =>
    push(`t-${v}`, labelOf(TIME_LEFT_OPTIONS, v), filters.timeBuckets, v),
  );
  filters.productTypes.value.forEach((v) => push(`p-${v}`, v, filters.productTypes, v));
  filters.conditions.value.forEach((v) =>
    push(`c-${v}`, shortCondition(v), filters.conditions, v),
  );
  filters.languages.value.forEach((v) => push(`l-${v}`, v, filters.languages, v));
  if (filters.setQuery.value.trim()) {
    out.push({
      id: "set",
      label: `Set: ${filters.setQuery.value.trim()}`,
      remove: () => (filters.setQuery.value = ""),
    });
  }
  if (filters.priceMin.value != null || filters.priceMax.value != null) {
    out.push({
      id: "price",
      label: priceRangeLabel(filters.priceMin.value, filters.priceMax.value),
      remove: () => {
        filters.priceMin.value = null;
        filters.priceMax.value = null;
      },
    });
  }
  return out;
});
</script>

<style scoped>
/* Phone trigger buttons: 34px visible (kai's size), 44px to the finger. */
.trigger {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  height: 34px;
  padding: 0 0.875rem;
  border-radius: 9999px;
  border-width: 1px;
  font-size: 0.75rem;
  line-height: 1rem;
  font-weight: 600;
  white-space: nowrap;
  transition: background-color 150ms, border-color 150ms, transform 120ms;
}
.trigger::before {
  content: "";
  position: absolute;
  inset: -5px 0;
}
.trigger:active {
  transform: scale(0.97);
}
/* Rail section label (matches FilterGroup) */
.sb-label {
  font-size: 13px;
  font-weight: 600;
  opacity: 0.7;
  margin-bottom: 4px;
}
</style>
