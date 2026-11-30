<template>
  <!-- Same frame as the shop (pages/index.vue): rail width, gaps, loading
       skeleton and empty states match so the two grids feel like one app. -->
  <div class="lg:flex lg:gap-8 xl:gap-10">
    <!-- ── Filter sidebar (desktop only) ─────────────────────────────── -->
    <aside
      v-if="!loading"
      class="hidden lg:block w-56 xl:w-60 shrink-0 sticky top-[8.75rem] self-start max-h-[calc(100vh-12.5rem)] overflow-y-auto no-scrollbar"
    >
      <ListingFilters
        :filters="filters"
        :sidebar="true"
        kind="auction"
        :tcg-counts="tcgCounts"
        :result-count="publicAuctions.length"
      />
    </aside>

    <!-- ── Main content ───────────────────────────────────────────────── -->
    <div class="flex-1 min-w-0">
      <ListingBanner placement="auctions" />
      <!-- Mobile filter trigger (hidden on desktop) -->
      <div v-if="!loading" class="lg:hidden mb-2">
        <ListingFilters
          :filters="filters"
          kind="auction"
          :tcg-counts="tcgCounts"
          :result-count="publicAuctions.length"
        />
      </div>

      <!-- Loading: skeleton tiles in the same grid, like the shop. -->
      <div
        v-if="loading"
        class="-mx-1.5 lg:mx-0 grid grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2 sm:gap-4 xl:gap-5"
        role="status"
        aria-label="Loading auctions"
      >
        <CardTileSkeleton v-for="n in 10" :key="n" />
      </div>

      <!-- Empty because filters hid everything: offer a way back out
           (this used to say "No live auctions yet"). -->
      <EmptyState
        v-else-if="publicAuctions.length === 0 && filters.activeCount.value > 0"
        headline="No auctions match these filters"
        caption="Try removing a filter or widening the price range."
      >
        <template #icon>
          <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 5h18l-7 8v6l-4-2v-4z" />
          </svg>
        </template>
        <button
          type="button"
          @click="filters.reset()"
          class="inline-flex items-center px-4 py-2 rounded-full text-sm font-semibold bg-ink text-white dark:bg-white dark:text-ink hover:opacity-90 transition-opacity"
        >
          Clear filters
        </button>
      </EmptyState>

      <!-- No auctions at all -->
      <EmptyState
        v-else-if="publicAuctions.length === 0"
        headline="No live auctions yet"
        caption="Be the first to auction a card."
      />

      <!-- Nothing live: say so up front, then show what recently ended. -->
      <template v-else>
        <div
          v-if="splitByLive && liveAuctions.length === 0 && !endedOnlyFilter"
          class="surface rounded-2xl px-4 py-10 text-center mb-6"
        >
          <p class="text-base font-semibold text-ink dark:text-white">
            No live auctions right now
          </p>
          <p class="mt-1 text-sm text-ink-muted dark:text-zinc-400">
            Check back soon, or start one by listing a card.
          </p>
        </div>

        <!-- Grid: under "Ending soon", live auctions first and ended ones
             in their own section below. -->
        <div
          v-if="!splitByLive || liveAuctions.length"
          class="-mx-1.5 lg:mx-0 grid grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2 sm:gap-4 xl:gap-5"
        >
          <CardTile
            v-for="auction in splitByLive ? liveAuctions : publicAuctions"
            :key="auction.id"
            :auction="auction"
          />
        </div>

        <template v-if="splitByLive && endedAuctions.length">
          <h2
            class="text-sm font-semibold text-ink-muted dark:text-zinc-400 mb-3"
            :class="liveAuctions.length ? 'mt-10' : ''"
          >
            Recently ended
          </h2>
          <div
            class="-mx-1.5 lg:mx-0 grid grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2 sm:gap-4 xl:gap-5"
          >
            <CardTile
              v-for="auction in endedAuctions"
              :key="auction.id"
              :auction="auction"
            />
          </div>
        </template>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Auction } from "~/composables/useAuctions";
import { countByGame } from "~/shared/listing-filters";

useHead({
  title: "Live Pokemon Card Auctions | TCGo Marketplace",
  meta: [
    {
      name: "description",
      content:
        "Bid on live Pokemon TCG card auctions. Real-time bidding, anti-snipe protection, and auto-bid features. Find rare cards in Malaysia's top TCG marketplace.",
    },
  ],
});

const { auctions, loading } = useAuctions();
const filters = useListingFilters({ defaultSort: "ending-soon" });

// Ticks every 30s so Status / Time left filters and the live/ended split
// follow auctions as they end, instead of freezing at page load.
const now = ref(Date.now());
let tick: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  now.value = Date.now();
  tick = setInterval(() => (now.value = Date.now()), 30_000);
});
onBeforeUnmount(() => clearInterval(tick));

const visibleAuctions = computed(() =>
  auctions.value.filter((a: Auction) => !a.isPrivate),
);
const tcgCounts = computed(() => countByGame(visibleAuctions.value));

// "Ending soon" already orders live before ended (compareEndingSoon); split
// at that boundary so ended auctions sit in their own section and an
// all-ended list says nothing is live instead of looking like live stock.
const publicAuctions = computed(() => filters.apply(visibleAuctions.value, now.value));

// Someone who filtered to "Ended" doesn't need telling nothing is live.
const endedOnlyFilter = computed(
  () => filters.statuses.value.length > 0 && !filters.statuses.value.includes("live"),
);
const splitByLive = computed(() => filters.sort.value === "ending-soon");
const isLive = (a: Auction) => (a.endsAt ?? 0) > now.value;
const liveAuctions = computed(() => publicAuctions.value.filter(isLive));
const endedAuctions = computed(() =>
  publicAuctions.value.filter((a) => !isLive(a)),
);
</script>
