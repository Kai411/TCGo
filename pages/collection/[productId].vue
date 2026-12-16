<template>
  <div class="max-w-6xl mx-auto">
    <!-- Phone: the hero below (and its loading skeleton) carries an
         icon-only back button, so this labelled one is desktop only, except
         on "not found", where there is no hero. -->
    <button
      type="button"
      :class="card || loading ? 'hidden lg:inline-flex' : ''"
      class="mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm lg:mb-5 lg:min-h-0 font-semibold text-ink-muted dark:text-zinc-400 hover:text-ink dark:hover:text-white transition-colors"
      @click="goBack"
    >
      <svg
        class="w-4 h-4"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.25"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="m15 18-6-6 6-6" />
      </svg>
      Back to TCGo Dex
    </button>

    <DexCardHeroSkeleton
      v-if="loading"
      :chart-height="chartHeight"
      @back="goBack"
    />

    <div v-else-if="!card" class="surface rounded-2xl py-20 px-5 text-center">
      <p class="text-lg font-bold text-ink dark:text-white">Card not found</p>
      <p class="mt-1 text-sm text-ink-muted dark:text-zinc-400">
        This card may no longer be in TCGo Dex.
      </p>
      <NuxtLink
        to="/collection"
        class="mt-5 inline-flex items-center justify-center rounded-full bg-ink dark:bg-white px-5 py-2.5 text-sm font-semibold text-white dark:text-ink hover:opacity-90 transition-opacity"
      >
        Browse TCGo Dex
      </NuxtLink>
    </div>

    <template v-else>
      <DexCardHero
        :card="card"
        :secondary="secondary"
        :latest="latestChartPrice"
        :trend="trend"
        :range-label="selectedRangeLabel"
        :confidence="confidence"
        :low-confidence-note="lowConfidenceNote"
        :in-collection="inCollection"
        :owned-quantity="ownedQuantity"
        :collection-busy="collectionBusy"
        :collection-label="collectionButtonLabel"
        :collection-disabled="collectionBusy || (!!user && collectionLoading)"
        :signed-in="!!user"
        :listing-count="activeRawListings.length + activeGradedListings.length"
        :ebay-available="ebayState !== 'hidden'"
        :ebay-loading="ebayState === 'loading'"
        @back="goBack"
        @collect="handleCollectionToggle"
        @increment="handleCollectionIncrement"
        @decrement="handleCollectionDecrement"
        @open-ebay="ebayOpen = true"
        @jump-listings="jumpToListings"
      >
        <section class="mt-3 lg:mt-7 lg:border-t lg:border-black/[0.06] lg:pt-6 lg:dark:border-white/[0.08]">
          <!-- The range switch alone, right-aligned (kai's mockup): the price
               and change are already beside the card. The heading stays for
               screen readers. -->
          <div class="flex items-center justify-end">
            <h2 class="sr-only">Raw card trend</h2>
            <div class="text-right">
              <div
                class="inline-flex rounded-full bg-canvas-sunken p-1 dark:bg-white/[0.05]"
                role="group"
                aria-label="Price history range"
              >
                <button
                  v-for="option in availableRangeOptions"
                  :key="option.days"
                  type="button"
                  :disabled="option.disabled"
                  class="inline-flex min-w-11 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-35"
                  :class="
                    selectedRange === option.days && !option.disabled
                      ? 'bg-white text-ink shadow-pill dark:bg-zinc-700 dark:text-white'
                      : 'text-ink-muted hover:text-ink dark:text-zinc-400 dark:hover:text-white'
                  "
                  :aria-pressed="selectedRange === option.days"
                  :title="
                    option.disabled
                      ? option.disabledReason
                      : `Show ${option.label} price history`
                  "
                  @click="selectedRange = option.days"
                >
                  <svg
                    v-if="option.disabled"
                    class="h-3 w-3"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="5" y="10" width="14" height="10" rx="2" />
                    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                  </svg>
                  {{ option.label }}
                </button>
              </div>
            </div>
          </div>

          <div class="mt-3">
            <PriceTrendChart
              :trend="trend"
              :carried-from="carriedFrom"
              :loading="trendLoading"
              :height="chartHeight"
              header-class="hidden"
            />
          </div>
        </section>
      </DexCardHero>

      <section class="panel surface rounded-2xl mt-6 p-5 sm:p-6">
        <!-- The chart's range in figures, and how fresh the data is. Below
             the first screen on a phone, so the card and chart keep it. -->
        <dl
          class="grid grid-cols-3 divide-x divide-black/[0.06] text-center dark:divide-white/[0.08]"
        >
          <div class="px-2">
            <dt class="text-micro text-ink-soft dark:text-zinc-500">
              Market low
            </dt>
            <dd class="mt-1 text-sm font-bold text-ink dark:text-white tabular-price">
              {{ rangeLow != null ? formatMyr(rangeLow) : "—" }}
            </dd>
          </div>
          <div class="px-2">
            <dt class="text-micro text-ink-soft dark:text-zinc-500">
              Market high
            </dt>
            <dd class="mt-1 text-sm font-bold text-ink dark:text-white tabular-price">
              {{ rangeHigh != null ? formatMyr(rangeHigh) : "—" }}
            </dd>
          </div>
          <div class="px-2">
            <dt class="text-micro text-ink-soft dark:text-zinc-500">
              Graded
            </dt>
            <dd class="mt-1 text-sm font-bold text-ink dark:text-white">
              {{ activeGradedListings.length }}
              {{ activeGradedListings.length === 1 ? "listing" : "listings" }}
            </dd>
          </div>
        </dl>

        <div
          v-if="fullTrend"
          class="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-4 text-micro leading-relaxed text-ink-soft dark:border-white/[0.08] dark:text-zinc-500"
        >
          <p>
            {{ selectedCoverageLabel }} No missing dates or prices are
            estimated.
          </p>
          <span
            class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold"
            :class="
              historyIsStale
                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            "
          >
            <span
              class="h-1.5 w-1.5 rounded-full bg-current"
              aria-hidden="true"
            />
            {{ historyFreshnessLabel }}
          </span>
        </div>
        <p
          v-else
          class="mt-5 text-micro leading-relaxed text-ink-soft dark:text-zinc-500"
        >
          TCGplayer raw-card market data, converted from USD to MYR. The chart
          only draws when at least two recorded snapshots are available.
        </p>
      </section>

      <!-- Raw copies. The page only ever showed graded supply, which is the
           smaller half of the market and never the cheapest way to own the
           card — a reader could see three slabs and conclude nobody was
           selling it. -->
      <section
        id="tcgo-listings"
        class="panel surface rounded-2xl mt-6 scroll-mt-20 p-5 sm:p-6"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span class="eyebrow">Ungraded prices</span>
            <h2
              class="mt-1 text-lg font-bold tracking-tight text-ink dark:text-white lg:text-xl"
            >
              Active listings
            </h2>
            <p class="mt-1 max-w-xl text-sm text-ink-muted dark:text-zinc-400">
              Asking prices for raw, ungraded copies of this printing on TCGo.
            </p>
          </div>
          <span class="chip chip-accent">TCGo marketplace</span>
        </div>

        <div v-if="listingsLoading" class="flex justify-center py-12">
          <DexLoader size="sm" label="Loading listings" />
        </div>

        <div
          v-else-if="rawRows.length === 0"
          class="mt-6 rounded-xl border border-dashed border-black/[0.10] dark:border-white/[0.12] py-9 px-5 text-center"
        >
          <div
            class="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300"
          >
            <svg
              class="w-5 h-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <rect x="4" y="3" width="16" height="18" rx="2" />
              <path d="M8 8h8M8 12h5" />
            </svg>
          </div>
          <p class="mt-3 text-sm font-semibold text-ink dark:text-white">
            No ungraded listings yet
          </p>
          <p class="mt-1 text-xs text-ink-muted dark:text-zinc-400">
            Prices will appear when a seller lists a raw copy of this card.
          </p>
        </div>

        <div
          v-else
          class="panel-tile mt-6 overflow-hidden rounded-xl border border-black/[0.06] dark:border-white/[0.08]"
        >
          <div class="hidden sm:block overflow-x-auto">
            <table class="w-full min-w-[600px] text-sm">
              <thead class="bg-canvas-sunken dark:bg-white/[0.03]">
                <tr
                  class="text-left text-micro text-ink-soft dark:text-zinc-500"
                >
                  <th class="px-4 py-3 font-semibold">Condition</th>
                  <th class="px-4 py-3 font-semibold">Lowest ask</th>
                  <th class="px-4 py-3 font-semibold">Price range</th>
                  <th class="px-4 py-3 font-semibold">Available</th>
                  <th class="px-4 py-3 font-semibold">
                    <span class="sr-only">View</span>
                  </th>
                </tr>
              </thead>
              <tbody
                class="divide-y divide-black/[0.06] dark:divide-white/[0.06]"
              >
                <tr v-for="row in rawRows" :key="row.key">
                  <td class="px-4 py-4">
                    <span
                      class="inline-flex items-center rounded-md bg-sky-100 px-2 py-1 text-xs font-extrabold text-sky-900 dark:bg-sky-500/20 dark:text-sky-200"
                    >
                      {{ row.condition }}
                    </span>
                  </td>
                  <td
                    class="px-4 py-4 font-bold text-ink dark:text-white tabular-price"
                  >
                    RM {{ formatMyr(row.low) }}
                  </td>
                  <td
                    class="px-4 py-4 text-ink-muted dark:text-zinc-300 tabular-price"
                  >
                    {{ formatPriceRange(row.low, row.high) }}
                  </td>
                  <td class="px-4 py-4 text-ink-muted dark:text-zinc-300">
                    {{ row.count }}
                    {{ row.count === 1 ? "listing" : "listings" }}
                  </td>
                  <td class="px-4 py-4 text-right">
                    <NuxtLink
                      :to="`/cards/${row.lowestListingId}`"
                      class="inline-flex items-center gap-1 text-xs font-bold text-pokemon-red hover:underline"
                    >
                      View
                      <svg
                        class="w-3.5 h-3.5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.5"
                        aria-hidden="true"
                      >
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                    </NuxtLink>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div
            class="sm:hidden divide-y divide-black/[0.06] dark:divide-white/[0.06]"
          >
            <NuxtLink
              v-for="row in rawRows"
              :key="row.key"
              :to="`/cards/${row.lowestListingId}`"
              class="flex items-center justify-between gap-4 py-4 lg:px-4 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
            >
              <div>
                <span
                  class="inline-flex items-center rounded-md bg-sky-100 px-2 py-1 text-xs font-extrabold text-sky-900 dark:bg-sky-500/20 dark:text-sky-200"
                >
                  {{ row.condition }}
                </span>
                <p class="mt-2 text-micro text-ink-soft dark:text-zinc-500">
                  {{ row.count }} {{ row.count === 1 ? "listing" : "listings" }}
                </p>
              </div>
              <div class="text-right">
                <p
                  class="text-sm font-bold text-ink dark:text-white tabular-price"
                >
                  RM {{ formatMyr(row.low) }}
                </p>
                <p
                  v-if="row.high !== row.low"
                  class="mt-0.5 text-2xs text-ink-soft dark:text-zinc-500"
                >
                  up to RM {{ formatMyr(row.high) }}
                </p>
              </div>
            </NuxtLink>
          </div>
        </div>

        <p
          v-if="rawRows.length"
          class="mt-4 text-micro leading-relaxed text-ink-soft dark:text-zinc-500"
        >
          These are seller asking prices, not appraisal values. Condition is the
          seller's own assessment. Tap a row to view the lowest-priced listing.
        </p>
      </section>

      <section class="panel surface rounded-2xl mt-6 p-5 sm:p-6">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span class="eyebrow">Graded prices</span>
            <h2
              class="mt-1 text-lg font-bold tracking-tight text-ink dark:text-white lg:text-xl"
            >
              Active graded listings
            </h2>
            <p class="mt-1 max-w-xl text-sm text-ink-muted dark:text-zinc-400">
              Asking prices for professionally graded copies of this printing on
              TCGo.
            </p>
          </div>
          <span class="chip chip-accent">TCGo marketplace</span>
        </div>

        <div v-if="listingsLoading" class="flex justify-center py-12">
          <DexLoader size="sm" label="Loading listings" />
        </div>

        <div
          v-else-if="gradedRows.length === 0"
          class="mt-6 rounded-xl border border-dashed border-black/[0.10] dark:border-white/[0.12] py-9 px-5 text-center"
        >
          <div
            class="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300"
          >
            <svg
              class="w-5 h-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <rect x="5" y="3" width="14" height="18" rx="2" />
              <path d="M8 7h8M8 11h8M9 17h6" />
            </svg>
          </div>
          <p class="mt-3 text-sm font-semibold text-ink dark:text-white">
            No graded prices yet
          </p>
          <p class="mt-1 text-xs text-ink-muted dark:text-zinc-400">
            Prices will appear when a seller lists a matched graded copy.
          </p>
        </div>

        <div
          v-else
          class="panel-tile mt-6 overflow-hidden rounded-xl border border-black/[0.06] dark:border-white/[0.08]"
        >
          <div class="hidden sm:block overflow-x-auto">
            <table class="w-full min-w-[600px] text-sm">
              <thead class="bg-canvas-sunken dark:bg-white/[0.03]">
                <tr
                  class="text-left text-micro text-ink-soft dark:text-zinc-500"
                >
                  <th class="px-4 py-3 font-semibold">Grade</th>
                  <th class="px-4 py-3 font-semibold">Lowest ask</th>
                  <th class="px-4 py-3 font-semibold">Price range</th>
                  <th class="px-4 py-3 font-semibold">Available</th>
                  <th class="px-4 py-3 font-semibold">
                    <span class="sr-only">View</span>
                  </th>
                </tr>
              </thead>
              <tbody
                class="divide-y divide-black/[0.06] dark:divide-white/[0.06]"
              >
                <tr v-for="row in gradedRows" :key="row.key">
                  <td class="px-4 py-4">
                    <span
                      class="inline-flex items-center gap-1.5 rounded-md bg-amber-400 px-2 py-1 text-xs font-extrabold text-amber-950"
                    >
                      <span class="">{{
                        row.provider
                      }}</span>
                      <span>{{ row.grade }}</span>
                    </span>
                  </td>
                  <td
                    class="px-4 py-4 font-bold text-ink dark:text-white tabular-price"
                  >
                    RM {{ formatMyr(row.low) }}
                  </td>
                  <td
                    class="px-4 py-4 text-ink-muted dark:text-zinc-300 tabular-price"
                  >
                    {{ formatPriceRange(row.low, row.high) }}
                  </td>
                  <td class="px-4 py-4 text-ink-muted dark:text-zinc-300">
                    {{ row.count }}
                    {{ row.count === 1 ? "listing" : "listings" }}
                  </td>
                  <td class="px-4 py-4 text-right">
                    <NuxtLink
                      :to="`/cards/${row.lowestListingId}`"
                      class="inline-flex items-center gap-1 text-xs font-bold text-pokemon-red hover:underline"
                    >
                      View
                      <svg
                        class="w-3.5 h-3.5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.5"
                        aria-hidden="true"
                      >
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                    </NuxtLink>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div
            class="sm:hidden divide-y divide-black/[0.06] dark:divide-white/[0.06]"
          >
            <NuxtLink
              v-for="row in gradedRows"
              :key="row.key"
              :to="`/cards/${row.lowestListingId}`"
              class="flex items-center justify-between gap-4 py-4 lg:px-4 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
            >
              <div>
                <span
                  class="inline-flex items-center gap-1 rounded-md bg-amber-400 px-2 py-1 text-xs font-extrabold text-amber-950"
                >
                  <span class="">{{
                    row.provider
                  }}</span>
                  <span>{{ row.grade }}</span>
                </span>
                <p class="mt-2 text-micro text-ink-soft dark:text-zinc-500">
                  {{ row.count }} {{ row.count === 1 ? "listing" : "listings" }}
                </p>
              </div>
              <div class="text-right">
                <p
                  class="text-sm font-bold text-ink dark:text-white tabular-price"
                >
                  RM {{ formatMyr(row.low) }}
                </p>
                <p
                  v-if="row.high !== row.low"
                  class="mt-0.5 text-2xs text-ink-soft dark:text-zinc-500"
                >
                  up to RM {{ formatMyr(row.high) }}
                </p>
              </div>
            </NuxtLink>
          </div>
        </div>

        <p
          v-if="gradedRows.length"
          class="mt-4 text-micro leading-relaxed text-ink-soft dark:text-zinc-500"
        >
          These are seller asking prices, not independent appraisal values. Tap
          a row to view the lowest-priced listing.
        </p>
      </section>

      <!-- Below TCGo's own listings: eBay asking prices, a separate source. -->
      <!-- Desktop: an ordinary section here. Phone: the same component,
           mounted once, becomes a bottom sheet opened from the eBay action,
           so the action knows whether eBay has anything before it is shown
           and the listings are fetched once. -->
      <!-- Moved to <body> on phones: the page wrapper's enter animation
           leaves a transform that would trap a fixed sheet inside it. -->
      <Teleport to="body" :disabled="!isPhone">
      <div
        class="dex-ebay-backdrop lg:hidden"
        :class="{ 'is-open': ebayOpen }"
        aria-hidden="true"
        @click="ebayOpen = false"
      />
      <div
        class="dex-ebay-sheet"
        :class="{ 'is-open': ebayOpen }"
        :role="ebayOpen ? 'dialog' : undefined"
        :aria-modal="ebayOpen ? 'true' : undefined"
        aria-labelledby="ebay-listings-title"
        @keydown.esc="ebayOpen = false"
      >
        <div class="sticky top-0 z-10 flex items-center justify-end bg-inherit pt-2 lg:hidden">
          <span
            class="absolute left-1/2 top-2.5 h-1 w-9 -translate-x-1/2 rounded-full bg-black/15 dark:bg-white/20"
            aria-hidden="true"
          />
          <button
            ref="ebayClose"
            type="button"
            class="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-black/[0.05] active:scale-[0.96] dark:text-zinc-400 dark:hover:bg-white/[0.08]"
            aria-label="Close eBay listings"
            @click="ebayOpen = false"
          >
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <EbayListings
          class="max-lg:!mt-0"
          :name="card.name"
          :number="card.number"
          :language="card.language"
          @state="ebayState = $event"
        />
      </div>
      </Teleport>

      <section v-if="relatedLoading || relatedCards.length" class="mt-10 pb-4">
        <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <span class="eyebrow">Keep exploring</span>
            <h2
              class="mt-1 text-lg font-bold tracking-tight text-ink dark:text-white lg:text-2xl"
            >
              Cards you may also like
            </h2>
          </div>
          <NuxtLink
            :to="`/collection?set=${encodeURIComponent(card.setName)}`"
            class="inline-flex items-center gap-1 text-xs font-bold text-pokemon-red hover:underline"
          >
            Explore set
            <svg
              class="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </NuxtLink>
        </div>

        <!-- The Dex's own list: the same flat hairline grid and tiles as
             search results (pages/collection/index.vue), edge to edge on a
             phone. An owned card shows its copies; the rest an add button. -->
        <div
          v-if="relatedLoading"
          class="-mx-4 grid grid-cols-3 overflow-hidden border-y border-black/[0.06] dark:border-white/[0.08] lg:mx-0 lg:grid-cols-5 lg:rounded-xl lg:border-x"
          aria-label="Loading recommended cards"
        >
          <div
            v-for="index in 6"
            :key="index"
            :class="index === 6 ? 'lg:hidden' : ''"
            class="p-2.5 shadow-[1px_0_0_0_rgba(0,0,0,0.06),0_1px_0_0_rgba(0,0,0,0.06)] dark:shadow-[1px_0_0_0_rgba(255,255,255,0.08),0_1px_0_0_rgba(255,255,255,0.08)] sm:p-3"
          >
            <div
              class="mx-auto aspect-[2.5/3.5] w-[86%] animate-pulse rounded-[6px] bg-black/[0.05] dark:bg-white/[0.05]"
            />
            <div class="mt-2.5 space-y-1.5">
              <div class="h-3 w-2/3 animate-pulse rounded bg-black/[0.06] dark:bg-white/[0.06]" />
              <div class="h-2 w-full animate-pulse rounded bg-black/[0.05] dark:bg-white/[0.05]" />
              <div class="h-3 w-1/2 animate-pulse rounded bg-black/[0.06] dark:bg-white/[0.06]" />
            </div>
          </div>
        </div>

        <div
          v-else
          class="-mx-4 grid grid-cols-3 overflow-hidden border-y border-black/[0.06] dark:border-white/[0.08] lg:mx-0 lg:grid-cols-5 lg:rounded-xl lg:border-x"
        >
          <!-- Six fill two rows of three on a phone; desktop's row of five
               leaves the sixth out. -->
          <CollectionOwnedTile
            v-for="(relatedCard, index) in relatedCards"
            :key="relatedCard.productId"
            :card="relatedCard"
            :quantity="quantityOf(relatedCard.productId)"
            :busy="relatedBusyIds.has(relatedCard.productId)"
            addable
            readonly
            :class="index === 5 ? 'lg:hidden' : ''"
            class="shadow-[1px_0_0_0_rgba(0,0,0,0.06),0_1px_0_0_rgba(0,0,0,0.06)] dark:shadow-[1px_0_0_0_rgba(255,255,255,0.08),0_1px_0_0_rgba(255,255,255,0.08)]"
            @add="handleRelatedToggle(relatedCard.productId)"
          />
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { Card } from "~/composables/useCards";
import {
  buildPriceTrend,
  type CatalogMatch,
  type PriceTrend,
} from "~/composables/useCardCatalog";
import { carryToToday } from "~/shared/price-history";
import {
  CONFIDENCE_CLASS,
  CONFIDENCE_LABEL,
  priceConfidence,
} from "~/shared/price-confidence";

type HistoryDays = 30 | 90 | 365;

interface RawPriceRow {
  key: string;
  condition: string;
  low: number;
  high: number;
  count: number;
  lowestListingId: string;
}

interface GradedPriceRow {
  key: string;
  provider: string;
  grade: string;
  low: number;
  high: number;
  count: number;
  lowestListingId: string;
}

const route = useRoute();
const router = useRouter();
const productId = computed(() => Number(route.params.productId));

const {
  getCardWithPrice,
  getPriceHistory,
  getRelatedCards,
  getSecondaryPrice,
  withSecondaryPrices,
} = useCardCatalog();
const { cards: marketplaceCards, loading: listingsLoading } = useCards();
const { user } = useAuth();
const { requireSignIn } = useSignInGate();
const {
  loading: collectionLoading,
  listenMyCollection,
  stopListening,
  isInCollection,
  quantityOf,
  addCopy,
  removeCopy,
  toggleInCollection,
} = useUserCollection();

const card = ref<CatalogMatch | null>(null);

// A second opinion, fetched for every card and shown when there is no primary
// price at all — which is the case this exists for. TCGPlayer derives a market
// price from recent sales, so a card that barely trades has none: 34 of 61
// Gold Stars, the EX Deoxys Rayquaza ★ among them.
const secondary = ref<Awaited<ReturnType<typeof getSecondaryPrice>>>(null);
watch(
  card,
  async (c) => {
    secondary.value = null;
    if (!c) return;
    secondary.value = await getSecondaryPrice(c.productId);
  },
  { immediate: true },
);
const fullTrend = ref<PriceTrend | null>(null);
const relatedCards = ref<CatalogMatch[]>([]);
const loading = ref(true);
const trendLoading = ref(false);
const relatedLoading = ref(false);
const collectionBusy = ref(false);
const relatedBusyIds = ref<Set<number>>(new Set());
const selectedRange = ref<HistoryDays>(90);
let detailRequest = 0;
let relatedRequest = 0;

const rangeDefinitions: Array<{ label: string; days: HistoryDays }> = [
  { label: "1M", days: 30 },
  { label: "3M", days: 90 },
  { label: "1Y", days: 365 },
];

// The headline is the newest real point on the chart, so the two always
// agree (kai 2026-12-04). When TCGPlayer has stopped publishing a market
// price the series ends early: the last price is carried to today, drawn
// dashed, and the headline says when it was last updated. Display only;
// nothing is stored.
const carried = computed(() =>
  fullTrend.value ? carryToToday(fullTrend.value.points) : null,
);
const latestChartPrice = computed(() => {
  const last = fullTrend.value?.points.at(-1);
  return last ? { market: last.market, date: last.date } : null;
});
const carriedFrom = computed(() => carried.value?.carriedFrom ?? null);

const rangeTrends = computed(() =>
  rangeDefinitions.map((option) => ({
    ...option,
    trend: carried.value
      ? buildPriceTrend(carried.value.points, option.days)
      : null,
  })),
);

const rangeOptions = computed(() =>
  rangeTrends.value.map((option, index, options) => {
    const previous = index > 0 ? options[index - 1] : null;
    const snapshots = option.trend?.points.length ?? 0;
    const previousSnapshots = previous?.trend?.points.length ?? -1;
    const disabled = index > 0 && snapshots <= previousSnapshots;
    return {
      label: option.label,
      days: option.days,
      disabled,
      disabledReason: disabled
        ? `${option.label} is unavailable because it contains no additional recorded prices beyond ${previous!.label}.`
        : "",
    };
  }),
);

const RANGE_WORDS: Record<HistoryDays, string> = {
  30: "month",
  90: "3 months",
  365: "year",
};
const selectedRangeLabel = computed(() => RANGE_WORDS[selectedRange.value]);

// Market low and high are the lowest and highest market price on the chart
// for the range picked (1M, 3M, 1Y), so they move with it. Not TCGPlayer's
// listing low/high, which are today's asking prices and ran far apart from
// the chart (RM 304 to RM 3,269 on a RM 320 card). A dash when the range has
// no points.
const rangeLow = computed(() => (trend.value?.points.length ? trend.value.min : null));
const rangeHigh = computed(() => (trend.value?.points.length ? trend.value.max : null));

const trend = computed<PriceTrend | null>(
  () =>
    rangeTrends.value.find((option) => option.days === selectedRange.value)
      ?.trend ?? null,
);

const HISTORY_DAY_MS = 86_400_000;

// A range with no extra history is left out rather than shown locked with a
// note (kai 2026-11-29): the buttons that remain are the ones that work.
const availableRangeOptions = computed(() =>
  rangeOptions.value.filter((option) => !option.disabled),
);

const selectedCoverageLabel = computed(() => {
  const selected = trend.value;
  if (!selected) return "";
  const label =
    rangeDefinitions.find((option) => option.days === selectedRange.value)
      ?.label ?? "Selected range";
  // The carried-forward point is not a recorded snapshot.
  const recorded = carriedFrom.value
    ? selected.points.filter((point) => point.date <= carriedFrom.value!)
    : selected.points;
  const firstDate = recorded[0]?.date;
  const lastDate = recorded[recorded.length - 1]?.date;
  if (!firstDate || !lastDate) return "";
  const spanDays =
    Math.max(
      0,
      Math.round(
        (Date.parse(`${lastDate}T00:00:00Z`) -
          Date.parse(`${firstDate}T00:00:00Z`)) /
          HISTORY_DAY_MS,
      ),
    ) + 1;
  return `${label}: ${recorded.length} recorded ${recorded.length === 1 ? "snapshot" : "snapshots"} across ${spanDays} calendar ${spanDays === 1 ? "day" : "days"}.`;
});

const historyAgeDays = computed(() => {
  const latest = fullTrend.value?.latestAvailableDate;
  if (!latest) return 0;
  return Math.max(
    0,
    Math.floor(
      (Date.now() - Date.parse(`${latest}T00:00:00Z`)) / HISTORY_DAY_MS,
    ),
  );
});

const historyIsStale = computed(() => historyAgeDays.value > 2);
const historyFreshnessLabel = computed(() => {
  if (!fullTrend.value) return "No snapshots yet";
  if (historyAgeDays.value === 0) return "Latest snapshot today";
  if (historyAgeDays.value === 1) return "Latest snapshot yesterday";
  return `Latest snapshot ${historyAgeDays.value} days ago`;
});

const inCollection = computed(
  () =>
    Boolean(user.value) &&
    !collectionLoading.value &&
    Number.isFinite(productId.value) &&
    isInCollection(productId.value),
);

// Only rendered when the card is NOT collected — the owned state is the
// CollectedBadge, not this button.
const collectionButtonLabel = computed(() => {
  if (!user.value) return "Sign in to add";
  if (collectionLoading.value) return "Checking your Dex…";
  return "Add to Dex";
});

/** Copies of this card owned, for the badge and stepper. */
const ownedQuantity = computed(() =>
  Number.isFinite(productId.value) ? quantityOf(productId.value) : 0,
);

const handleCollectionIncrement = async () => {
  if (collectionBusy.value || !user.value || collectionLoading.value) return;
  collectionBusy.value = true;
  try {
    await addCopy(productId.value);
  } catch (err) {
    console.error("[collection detail] add copy failed:", err);
  } finally {
    collectionBusy.value = false;
  }
};

const handleCollectionDecrement = async () => {
  if (collectionBusy.value || !user.value || collectionLoading.value) return;
  collectionBusy.value = true;
  try {
    await removeCopy(productId.value);
  } catch (err) {
    console.error("[collection detail] remove copy failed:", err);
  } finally {
    collectionBusy.value = false;
  }
};

const normalizeText = (value?: string | null) =>
  (value ?? "").trim().toLocaleLowerCase().replace(/\s+/g, " ");
const normalizeNumber = (value?: string | null) =>
  normalizeText(value).replace(/\s+/g, "");

const listingMatchesCard = (listing: Card, catalogCard: CatalogMatch) => {
  const listingProductId = Number(listing.productId);
  if (Number.isFinite(listingProductId) && listingProductId > 0) {
    return listingProductId === catalogCard.productId;
  }

  if (normalizeText(listing.cardName) !== normalizeText(catalogCard.name)) {
    return false;
  }

  // Legacy listings may pre-date productId. Match those conservatively: an
  // exact set and compatible language are required before the printed number
  // can disambiguate the card. It is safer to omit a price than attach a slab
  // from another printing that happens to reuse the same collector number.
  const listingSet = normalizeText(listing.cardSet);
  const catalogSet = normalizeText(catalogCard.setName);
  if (!listingSet || !catalogSet || listingSet !== catalogSet) return false;

  const listingLanguage = (listing.language || "EN").toUpperCase();
  if (listingLanguage !== catalogCard.language.toUpperCase()) return false;

  const listingNumber = normalizeNumber(listing.cardNumber);
  const catalogNumber = normalizeNumber(catalogCard.number);

  if (!catalogNumber) return !listingNumber;
  if (!listingNumber) return false;

  return (
    listingNumber === catalogNumber ||
    listingNumber.split("/")[0] === catalogNumber.split("/")[0]
  );
};

const providerLabel = (listing: Card) => {
  if (listing.gradingProvider === "Others") {
    return listing.customGradingProvider?.trim() || "Graded";
  }
  return listing.gradingProvider?.trim() || "Graded";
};

const activeGradedListings = computed(() => {
  if (!card.value) return [];
  return marketplaceCards.value.filter(
    (listing) =>
      listing.productType === "Graded" &&
      !listing.sold &&
      (!listing.status || listing.status === "active") &&
      Number.isFinite(listing.price) &&
      listing.price > 0 &&
      listingMatchesCard(listing, card.value!),
  );
});

const activeRawListings = computed(() => {
  if (!card.value) return [];
  return marketplaceCards.value.filter(
    (listing) =>
      listing.productType === "Ungraded" &&
      !listing.sold &&
      (!listing.status || listing.status === "active") &&
      Number.isFinite(listing.price) &&
      listing.price > 0 &&
      listingMatchesCard(listing, card.value!),
  );
});

// Best condition first, matching how the grading table reads top-down. Taken
// from the list sellers pick from, so a condition added there orders itself.
const conditionOrder = new Map(UNGRADED_CONDITIONS.map((c, i) => [c, i]));

const rawRows = computed<RawPriceRow[]>(() => {
  const groups = new Map<string, Card[]>();
  for (const listing of activeRawListings.value) {
    const condition = listing.condition?.trim() || "Unspecified";
    const key = condition.toLocaleLowerCase();
    const group = groups.get(key) ?? [];
    group.push(listing);
    groups.set(key, group);
  }

  return [...groups.entries()]
    .map(([key, listings]) => {
      const sorted = [...listings].sort((a, b) => a.price - b.price);
      return {
        key,
        condition: sorted[0]!.condition?.trim() || "Unspecified",
        low: sorted[0]!.price,
        high: sorted[sorted.length - 1]!.price,
        count: sorted.length,
        lowestListingId: sorted[0]!.id,
      };
    })
    .sort(
      (a, b) =>
        (conditionOrder.get(a.condition as never) ?? 99) -
        (conditionOrder.get(b.condition as never) ?? 99),
    );
});

// How much to trust the figure above. See shared/price-confidence.ts — the
// short version is that one upstream source, refreshed on a schedule, is not
// equally reliable for a card that trades daily and one that trades yearly,
// and showing both as a bare number says otherwise.
const confidence = computed(() => {
  const t = trend.value;
  // Age of the newest REAL point: the carried-forward one is not a price.
  const latestDate = latestChartPrice.value?.date ?? t?.latestAvailableDate;
  const latest = latestDate ? new Date(latestDate) : null;
  const ageDays =
    latest && !Number.isNaN(latest.getTime())
      ? Math.max(0, (Date.now() - latest.getTime()) / 86_400_000)
      : null;
  return priceConfidence({
    // The same figure as the headline (DexCardHero).
    market:
      latestChartPrice.value?.market ??
      card.value?.price?.market ??
      secondary.value?.market ??
      null,
    ageDays,
    snapshotCount: fullTrend.value?.snapshotCount ?? 0,
    min: t?.min ?? null,
    max: t?.max ?? null,
    // Asking prices from raw copies only. A slab is a different product and
    // would drag the comparison somewhere the raw market price never claimed
    // to be.
    listingPrices: activeRawListings.value.map((l) => l.price),
    sourceCount: secondary.value ? 2 : 1,
    noLongerPublished: carriedFrom.value !== null,
  });
});

// One line under a low or missing price: the main reason, and what to do.
const lowConfidenceNote = computed(() => {
  const { level, reasons } = confidence.value;
  if (level !== "low" && level !== "none") return "";
  const lead = reasons[0] ?? "";
  return `${lead} Check recent sales before you price.`.trim();
});
// A different card is a different verdict; leaving it open would attach one
// card's reasons to another's price.

const providerOrder = new Map([
  ["PSA", 0],
  ["CGC", 1],
  ["BGS", 2],
  ["Beckett", 2],
  ["TAG", 3],
  ["ACE", 4],
]);

const gradedRows = computed<GradedPriceRow[]>(() => {
  const groups = new Map<string, Card[]>();
  for (const listing of activeGradedListings.value) {
    const provider = providerLabel(listing);
    const grade = listing.grade?.trim() || "—";
    const key = `${provider.toLocaleLowerCase()}::${grade.toLocaleLowerCase()}`;
    const group = groups.get(key) ?? [];
    group.push(listing);
    groups.set(key, group);
  }

  return [...groups.entries()]
    .map(([key, listings]) => {
      const sorted = [...listings].sort((a, b) => a.price - b.price);
      return {
        key,
        provider: providerLabel(sorted[0]!),
        grade: sorted[0]!.grade?.trim() || "—",
        low: sorted[0]!.price,
        high: sorted[sorted.length - 1]!.price,
        count: sorted.length,
        lowestListingId: sorted[0]!.id,
      };
    })
    .sort((a, b) => {
      const providerDiff =
        (providerOrder.get(a.provider) ?? 99) -
        (providerOrder.get(b.provider) ?? 99);
      if (providerDiff) return providerDiff;
      return (
        (Number.parseFloat(b.grade) || 0) - (Number.parseFloat(a.grade) || 0)
      );
    });
});

const loadRelated = async (
  sourceCard: CatalogMatch,
  detailRequestAtStart: number,
) => {
  const request = ++relatedRequest;
  relatedLoading.value = true;
  try {
    const nextCards = await withSecondaryPrices(await getRelatedCards(sourceCard, 6));
    if (
      request === relatedRequest &&
      detailRequestAtStart === detailRequest &&
      productId.value === sourceCard.productId
    ) {
      relatedCards.value = nextCards;
    }
  } catch (err) {
    if (request === relatedRequest) {
      console.error("[collection detail] related cards failed:", err);
      relatedCards.value = [];
    }
  } finally {
    if (
      request === relatedRequest &&
      detailRequestAtStart === detailRequest &&
      productId.value === sourceCard.productId
    ) {
      relatedLoading.value = false;
    }
  }
};

const loadDetail = async () => {
  const id = productId.value;
  const request = ++detailRequest;
  // Invalidate recommendation work belonging to the previous route before
  // clearing the visible state.
  relatedRequest++;
  relatedCards.value = [];
  relatedLoading.value = false;
  relatedBusyIds.value = new Set();
  fullTrend.value = null;

  if (!Number.isSafeInteger(id) || id <= 0) {
    card.value = null;
    loading.value = false;
    trendLoading.value = false;
    return;
  }

  loading.value = true;
  trendLoading.value = true;
  try {
    // `getPriceHistory` returns all recorded points inside this window once.
    // The range buttons derive their smaller calendar windows locally.
    const [nextCard, nextFullTrend] = await Promise.all([
      getCardWithPrice(id),
      getPriceHistory(id, 365),
    ]);
    if (request !== detailRequest || productId.value !== id) return;

    card.value = nextCard;
    fullTrend.value = nextFullTrend;

    const selected = rangeOptions.value.find(
      (option) => option.days === selectedRange.value,
    );
    if (selected?.disabled) {
      selectedRange.value =
        rangeOptions.value.find((option) => !option.disabled)?.days ?? 30;
    }

    if (nextCard) void loadRelated(nextCard, request);
  } catch (err) {
    if (request === detailRequest) {
      console.error("[collection detail] load failed:", err);
      card.value = null;
      fullTrend.value = null;
    }
  } finally {
    if (request === detailRequest && productId.value === id) {
      loading.value = false;
      trendLoading.value = false;
    }
  }
};

watch(productId, loadDetail, { immediate: true });
watch(
  user,
  (currentUser) => {
    if (currentUser) {
      listenMyCollection();
    } else {
      stopListening();
    }
  },
  { immediate: true },
);

const handleCollectionToggle = async () => {
  if (!requireSignIn()) return;
  if (
    !Number.isSafeInteger(productId.value) ||
    collectionBusy.value ||
    collectionLoading.value
  ) {
    return;
  }
  collectionBusy.value = true;
  try {
    await toggleInCollection(productId.value);
  } finally {
    collectionBusy.value = false;
  }
};

const setRelatedBusy = (id: number, busy: boolean) => {
  const next = new Set(relatedBusyIds.value);
  if (busy) next.add(id);
  else next.delete(id);
  relatedBusyIds.value = next;
};

const handleRelatedToggle = async (id: number) => {
  if (relatedBusyIds.value.has(id)) return;
  setRelatedBusy(id, true);
  try {
    if (!requireSignIn()) return;
    if (collectionLoading.value) return;
    await toggleInCollection(id);
  } catch (err) {
    console.error("[collection detail] recommendation toggle failed:", err);
  } finally {
    setRelatedBusy(id, false);
  }
};

// The phone hero's background: the card's own colours, painted by the layout
// behind the nav and faded into the page. Same width the hero image uses.
useCardTint(
  computed(() => card.value?.imageUrl),
  240,
);

// eBay: on a phone it opens as a sheet from the action strip; the strip hides
// the action while eBay has nothing (not configured, outage, no match).
const ebayState = ref<"loading" | "hidden" | "ready">("loading");
const ebayOpen = ref(false);
const ebayClose = ref<HTMLButtonElement | null>(null);
useSheetScrollLock(ebayOpen);
watch(ebayOpen, async (open) => {
  if (!open) return;
  await nextTick();
  ebayClose.value?.focus({ preventScroll: true });
});
watch(productId, () => (ebayOpen.value = false));
// Phone layout = below Tailwind's lg. Server render and first paint assume
// desktop (sheet stays in place, hidden by CSS until opened anyway).
const isPhone = ref(false);
let stopPhoneQuery: (() => void) | undefined;
onMounted(() => {
  const query = window.matchMedia("(max-width: 1023.98px)");
  const sync = () => {
    isPhone.value = query.matches;
    if (!query.matches) ebayOpen.value = false;
  };
  sync();
  query.addEventListener("change", sync);
  stopPhoneQuery = () => query.removeEventListener("change", sync);
});
onBeforeUnmount(() => stopPhoneQuery?.());

// Phone: the chart grows with the screen (110px up to a 680px-tall view,
// 200px from 860px), so the card, its details and the chart all fit the first
// screen on any phone (see DexCardHero). Desktop keeps a fixed height.
// Read the small viewport (100svh, the height with the address bar shown)
// rather than innerHeight: innerHeight changes as the phone browser's bars
// hide and show while scrolling, which resized the chart and so the card.
// Without svh support, fall back to innerHeight and only re-read it when the
// width changes (rotation), never on a height-only scroll resize.
const viewportHeight = ref(844);
const smallViewportHeight = () => {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none";
  document.body.appendChild(probe);
  const h = probe.offsetHeight;
  probe.remove();
  return h || window.innerHeight;
};
let lastViewportWidth = 0;
const syncViewport = () => {
  if (window.innerWidth === lastViewportWidth) return;
  lastViewportWidth = window.innerWidth;
  viewportHeight.value = smallViewportHeight();
};
onMounted(() => {
  syncViewport();
  window.addEventListener("resize", syncViewport, { passive: true });
});
onBeforeUnmount(() => window.removeEventListener("resize", syncViewport));
const chartHeight = computed(() =>
  isPhone.value ? Math.round(Math.min(200, Math.max(110, (viewportHeight.value - 460) * 0.5))) : 220,
);

const jumpToListings = () => {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document
    .getElementById("tcgo-listings")
    ?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
};

const goBack = () => {
  if (window.history.length > 1) {
    router.back();
  } else {
    router.push("/collection");
  }
};

const formatMyr = (value: number) =>
  value.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatPriceRange = (low: number, high: number) =>
  low === high
    ? `RM ${formatMyr(low)}`
    : `RM ${formatMyr(low)}–${formatMyr(high)}`;

useHead(() => ({
  title: card.value
    ? `${card.value.name} Prices | TCGo Marketplace`
    : "Card Prices | TCGo Marketplace",
}));
</script>

<style scoped>
/* The eBay section as a phone bottom sheet. Same motion as BottomSheet.vue:
   a strong ease-out in, a quicker exit. visibility keeps it out of the tab
   order and the accessibility tree while closed. */
@media (max-width: 1023.98px) {
  .dex-ebay-sheet {
    position: fixed;
    inset: auto 0 0 0;
    z-index: 71;
    margin: 0 auto;
    max-width: 32rem;
    max-height: 85dvh;
    overflow-y: auto;
    overscroll-behavior: contain;
    border-radius: 1.5rem 1.5rem 0 0;
    padding: 0 1.25rem max(1rem, env(safe-area-inset-bottom));
    background: #fff;
    box-shadow: 0 -8px 32px rgb(0 0 0 / 0.12);
    transform: translateY(100%);
    visibility: hidden;
    transition:
      transform 200ms cubic-bezier(0.32, 0.72, 0, 1),
      visibility 0s linear 200ms;
  }
  .dark .dex-ebay-sheet {
    background: theme("colors.night.raised");
  }
  .dex-ebay-sheet.is-open {
    transform: none;
    visibility: visible;
    transition:
      transform 280ms cubic-bezier(0.32, 0.72, 0, 1),
      visibility 0s;
  }
  .dex-ebay-backdrop {
    position: fixed;
    inset: 0;
    z-index: 70;
    background: rgb(0 0 0 / 0.4);
    opacity: 0;
    pointer-events: none;
    transition: opacity 200ms ease-out;
  }
  .dark .dex-ebay-backdrop {
    background: rgb(0 0 0 / 0.6);
  }
  .dex-ebay-backdrop.is-open {
    opacity: 1;
    pointer-events: auto;
    transition-duration: 280ms;
  }
}
@media (max-width: 1023.98px) and (prefers-reduced-motion: reduce) {
  .dex-ebay-sheet {
    transform: none;
    opacity: 0;
    transition:
      opacity 150ms ease-out,
      visibility 0s linear 150ms;
  }
  .dex-ebay-sheet.is-open {
    opacity: 1;
    transition: opacity 150ms ease-out;
  }
}
</style>
