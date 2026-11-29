<template>
  <div class="max-w-6xl mx-auto">
    <!-- Phone: the hero below carries an icon-only back button, so this
         labelled one is desktop only — except while loading or on "not
         found", where there is no hero yet. -->
    <button
      type="button"
      :class="card && !loading ? 'hidden lg:inline-flex' : ''"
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

    <div v-if="loading" class="flex justify-center py-24">
      <div
        class="animate-spin rounded-full h-7 w-7 border-2 border-ink/10 border-t-pokemon-red"
      />
    </div>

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
      <DexCardMobileHero
        class="lg:hidden"
        :card="card"
        :secondary="secondary"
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
      />

      <section
        class="panel surface relative hidden overflow-hidden rounded-3xl lg:block border border-black/[0.06] dark:border-white/[0.08]"
      >
        <div
          class="pointer-events-none absolute hidden lg:block -right-24 -top-24 h-72 w-72 rounded-full bg-pokemon-red/[0.08] blur-3xl dark:bg-pokemon-red/[0.12]"
          aria-hidden="true"
        />
        <div
          class="pointer-events-none absolute hidden lg:block -bottom-32 left-1/4 h-72 w-72 rounded-full bg-pokemon-blue/[0.08] blur-3xl dark:bg-pokemon-blue/[0.12]"
          aria-hidden="true"
        />

        <!-- Phone: a small card beside the title, chips and collection
             control, then the price row across the full width. Every item is placed
             explicitly because the info column below dissolves (`contents`)
             into this grid. The second row is 1fr so the card's extra height
             lands under the collection control instead of spreading the title
             apart. -->
        <div
          class="panel-body relative grid grid-cols-[7.5rem_minmax(0,1fr)] grid-rows-[auto_auto_1fr_auto] gap-x-4 sm:grid-cols-[10rem_minmax(0,1fr)] lg:grid-cols-[minmax(230px,310px)_1fr] lg:grid-rows-none lg:items-center lg:gap-10 lg:p-10"
        >
          <div
            class="relative col-start-1 row-span-3 row-start-1 w-full self-start lg:row-span-1 lg:mx-0 lg:max-w-[310px] lg:self-auto"
          >
            <div
              class="absolute inset-x-5 bottom-0 h-1/2 rounded-full bg-black/15 blur-2xl dark:bg-black/40"
              aria-hidden="true"
            />
            <div
              class="relative aspect-[2.5/3.5] overflow-hidden bg-canvas-sunken ring-1 ring-black/[0.08] shadow-card-hover transition-transform duration-300 ease-premium rounded-xl lg:rounded-[1.35rem] lg:-rotate-1 lg:hover:rotate-0 dark:bg-white/[0.04] dark:ring-white/[0.10]"
            >
              <CardImage :src="card.imageUrl" :alt="card.name" />
            </div>
          </div>

          <div class="contents min-w-0 lg:flex lg:flex-col">
            <!-- Chips left, collection control top-right. It used to sit
                 beside the price at the foot of the column, which buried the
                 one action on the page below the fold on narrow screens. -->
            <!-- `contents` on a phone dissolves this wrapper so the chips and
                 the button become siblings of everything below, which is what
                 lets order-last move the button past them. From sm up it is an
                 ordinary row again and the desktop layout is untouched. -->
            <div
              class="contents lg:flex lg:flex-wrap lg:items-start lg:justify-between lg:gap-3"
            >
              <div
                class="col-start-2 row-start-2 mt-2.5 flex flex-wrap items-center gap-1.5 self-start lg:mt-0"
              >
                <span v-if="card.rarity" class="chip chip-gold">{{
                  card.rarity
                }}</span>
                <span class="chip">{{ card.language }}</span>
                <span v-if="card.price" class="chip">{{
                  card.price.subtype
                }}</span>
              </div>

              <!-- On a phone it sits beside the card under the chips, in space
                   the card's height leaves empty anyway, so it never pushes
                   the price down. -->
              <div
                class="col-start-2 row-start-3 mt-2.5 flex shrink-0 items-start gap-2 self-start lg:mt-0 lg:items-center lg:self-auto"
              >
                <!-- Owned: a status mark, not a button. The only action left
                     (changing how many copies) sits with the price below. -->
                <CollectedBadge v-if="inCollection" :quantity="ownedQuantity" size="sm" label />
                <!-- Phone: a quiet tinted pill the same height as the chips'
                     row rhythm, so it reads as an option rather than the
                     page's headline. The pseudo-element keeps a 44px tap
                     target. Desktop keeps the solid button. -->
                <button
                  v-if="!inCollection"
                  type="button"
                  :disabled="collectionBusy || (!!user && collectionLoading)"
                  class="relative inline-flex h-8 items-center justify-center gap-1.5 rounded-full bg-pokemon-blue/10 px-3 text-label font-semibold text-pokemon-blue transition-all before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] hover:bg-pokemon-blue/15 active:scale-[0.97] disabled:opacity-60 dark:bg-sky-400/15 dark:text-sky-300 lg:h-auto lg:min-w-[166px] lg:gap-2 lg:bg-pokemon-blue lg:px-5 lg:py-3 lg:text-sm lg:font-bold lg:text-white lg:shadow-sm lg:hover:-translate-y-0.5 lg:hover:bg-blue-700 lg:disabled:translate-y-0 lg:dark:bg-pokemon-blue lg:dark:text-white"
                  @click="handleCollectionToggle"
                >
                  <div
                    v-if="collectionBusy"
                    class="h-3.5 w-3.5 lg:h-4 lg:w-4 animate-spin rounded-full border-2 border-current/25 border-t-current"
                    aria-hidden="true"
                  />
                  <svg
                    v-else
                    class="h-3.5 w-3.5 lg:h-4 lg:w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  {{ collectionButtonLabel }}
                </button>

              </div>
            </div>

            <!-- Card name first, then the set (a link to the rest of the set)
                 and the printed number in smaller type. The language is a chip
                 below, not repeated here. -->
            <div class="col-start-2 row-start-1 flex min-w-0 flex-col lg:mt-5">
              <h1
                class="font-display text-2xl font-bold leading-tight tracking-tight text-ink dark:text-white sm:text-3xl lg:text-5xl lg:leading-none lg:tracking-tight"
              >
                {{ card.name }}
              </h1>
              <NuxtLink
                :to="`/collection?set=${encodeURIComponent(card.setName)}`"
                class="mt-1.5 line-clamp-2 self-start text-label font-medium leading-snug text-ink-muted transition-colors hover:text-pokemon-red dark:text-zinc-400 lg:mt-3 lg:text-base"
                :aria-label="`See other cards from ${card.setName}`"
              >
                {{ card.setName }}
                <svg
                  class="-mt-0.5 inline-block h-3.5 w-3.5 align-middle"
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
              <p
                v-if="card.number"
                class="mt-0.5 text-xs text-ink-soft tabular-price dark:text-zinc-500 lg:mt-1 lg:text-sm"
              >
                {{ card.number }}
              </p>
            </div>

            <!-- Label and confidence across the top, then the price left and
                 the copies stepper flush right on one row, so the stepper
                 reads as a property of the card rather than a second call to
                 action. A hairline on phones separates it from the card's
                 identity above. -->
            <div
              class="col-span-2 row-start-4 mt-4 border-t border-black/[0.06] pt-4 dark:border-white/[0.08] lg:mt-7 lg:border-t-0 lg:pt-0"
            >
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p
                    class="text-xs font-semibold text-ink-muted dark:text-zinc-400"
                  >
                    Raw market price
                  </p>
                  <span
                    class="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-micro font-semibold"
                    :class="CONFIDENCE_CLASS[confidence.level]"
                  >
                    {{ CONFIDENCE_LABEL[confidence.level] }}
                  </span>
                  <!-- The reasons used to live in a title attribute, which a
                       phone never shows. -->
                  <button
                    type="button"
                    @click="confidenceOpen = !confidenceOpen"
                    class="relative inline-flex h-[18px] w-[18px] items-center justify-center rounded-full border border-black/[0.15] text-2xs font-bold before:absolute before:-inset-3 before:content-[''] text-ink-muted transition-colors hover:border-pokemon-red hover:text-pokemon-red dark:border-white/[0.20] dark:text-zinc-400"
                    :aria-expanded="confidenceOpen"
                    aria-controls="price-confidence-why"
                    :aria-label="`Why this is ${CONFIDENCE_LABEL[confidence.level].toLowerCase()}`"
                  >
                    ?
                  </button>
                </div>

                <PriceConfidenceWhy
                  id="price-confidence-why"
                  v-model:open="confidenceOpen"
                  :confidence="confidence"
                  :note="lowConfidenceNote"
                />
              <div class="mt-2 flex items-center justify-between gap-4">
              <div class="min-w-0">
                <p
                  v-if="card.price"
                  class="text-4xl font-extrabold tracking-tight text-ink dark:text-white tabular-price sm:text-5xl"
                >
                  <span
                    class="mr-1 text-lg font-bold text-ink-muted dark:text-zinc-400 sm:text-2xl"
                    >RM</span
                  >{{ formatMyr(card.price.market) }}
                </p>
                <!-- No primary price. Show the second opinion rather than a
                     dead end, and say plainly that it is one — it is a
                     European market converted to ringgit, not the same number
                     from a different angle. -->
                <template v-else-if="secondary">
                  <p
                    class="text-4xl font-extrabold tracking-tight text-ink dark:text-white tabular-price sm:text-5xl"
                  >
                    <span
                      class="mr-1 text-lg font-bold text-ink-muted dark:text-zinc-400 sm:text-2xl"
                      >RM</span
                    >{{ formatMyr(secondary.market) }}
                  </p>
                  <p class="mt-1 text-xs text-ink-soft dark:text-zinc-500">
                    Second source · {{ secondary.currency }} converted. No
                    recent sales where we usually price this card.
                  </p>
                </template>
                <p
                  v-else
                  class="text-xl font-bold text-ink-muted dark:text-zinc-300"
                >
                  Price unavailable
                </p>
                <!-- Phone only: the chart's own headline repeats the price, so
                     on a phone it is hidden and the change sits here, on the
                     first screen. -->
                <p
                  v-if="trend && trend.changePct !== null && trend.points.length >= 2"
                  class="mt-2 inline-flex items-center gap-1 text-xs font-bold tabular-price lg:hidden"
                  :class="
                    trend.changePct >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  "
                >
                  {{ trend.changePct >= 0 ? "▲" : "▼" }}
                  {{ Math.abs(trend.changePct).toFixed(1) }}%
                  <span class="font-semibold text-ink-soft dark:text-zinc-500"
                    >past {{ selectedRangeLabel }}</span
                  >
                </p>
              </div>
              <div
                v-if="inCollection && user"
                class="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-black/[0.10] bg-canvas-raised px-0.5 dark:border-white/[0.12] dark:bg-night-raised"
              >
                <button
                  type="button"
                  :disabled="collectionBusy"
                  @click="handleCollectionDecrement"
                  class="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition-colors hover:text-pokemon-red disabled:opacity-50 dark:text-zinc-300"
                  :aria-label="ownedQuantity <= 1 ? 'Remove from Dex' : 'Remove one copy'"
                >
                  <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 12h14" /></svg>
                </button>
                <span class="min-w-[1.5rem] text-center text-sm font-bold tabular-price text-ink dark:text-white">
                  {{ ownedQuantity }}
                </span>
                <button
                  type="button"
                  :disabled="collectionBusy"
                  @click="handleCollectionIncrement"
                  class="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition-colors hover:text-pokemon-blue disabled:opacity-50 dark:text-zinc-300"
                  aria-label="Add another copy"
                >
                  <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>
                </button>
              </div>
              </div>

            </div>

            <!-- Desktop only. On a phone these sit under the chart instead,
                 so the price and its trend come first. -->
            <div
              class="mt-7 hidden grid-cols-3 gap-3 border-t border-black/[0.06] pt-5 dark:border-white/[0.08] lg:grid"
            >
              <div
                class="panel-tile rounded-xl bg-black/[0.025] px-3 py-3 dark:bg-white/[0.04]"
              >
                <p
                  class="text-micro text-ink-soft dark:text-zinc-500"
                >
                  Market low
                </p>
                <p
                  class="mt-1 text-sm font-bold text-ink dark:text-white tabular-price"
                >
                  {{ rangeLow != null ? `RM ${formatMyr(rangeLow)}` : "—" }}
                </p>
              </div>
              <div
                class="panel-tile rounded-xl bg-black/[0.025] px-3 py-3 dark:bg-white/[0.04]"
              >
                <p
                  class="text-micro text-ink-soft dark:text-zinc-500"
                >
                  Market high
                </p>
                <p
                  class="mt-1 text-sm font-bold text-ink dark:text-white tabular-price"
                >
                  {{ rangeHigh != null ? `RM ${formatMyr(rangeHigh)}` : "—" }}
                </p>
              </div>
              <div
                class="col-span-2 panel-tile rounded-xl bg-black/[0.025] px-3 py-3 dark:bg-white/[0.04] sm:col-span-1"
              >
                <p
                  class="text-micro text-ink-soft dark:text-zinc-500"
                >
                  Graded supply
                </p>
                <p class="mt-1 text-sm font-bold text-ink dark:text-white">
                  {{ activeGradedListings.length }}
                  {{
                    activeGradedListings.length === 1 ? "listing" : "listings"
                  }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="panel surface rounded-2xl mt-2 p-5 sm:p-6 lg:mt-8">
        <div class="flex flex-wrap items-center justify-end gap-4 lg:items-start lg:justify-between">
          <div>
            <span class="eyebrow hidden lg:inline-block">Price history</span>
            <!-- Phone: the range switch alone, right-aligned (kai's mockup);
                 the heading stays for screen readers. -->
            <h2
              class="sr-only text-lg font-bold tracking-tight text-ink dark:text-white lg:not-sr-only lg:mt-1 lg:text-xl"
            >
              Raw card trend
            </h2>
            <p
              v-if="historyCoverageLabel"
              class="mt-1.5 hidden text-xs text-ink-muted dark:text-zinc-400 lg:block"
            >
              {{ historyCoverageLabel }}
            </p>
          </div>
          <div class="text-right">
            <div
              class="inline-flex rounded-full bg-canvas-sunken p-1 dark:bg-white/[0.05]"
              role="group"
              aria-label="Price history range"
            >
              <button
                v-for="option in rangeOptions"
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
            <p
              v-if="unavailableRangeLabel"
              class="mt-2 max-w-xs text-2xs leading-relaxed text-amber-700 dark:text-amber-300"
            >
              {{ unavailableRangeLabel }}
            </p>
          </div>
        </div>

        <div class="mt-4 lg:mt-6">
          <PriceTrendChart
            :trend="trend"
            :loading="trendLoading"
            :height="190"
            header-class="hidden lg:flex"
          />
        </div>

        <!-- Phone only: the secondary figures from the top panel, moved
             under the chart. -->
        <dl
          class="mt-5 grid grid-cols-3 divide-x divide-black/[0.06] border-t border-black/[0.06] pt-4 text-center dark:divide-white/[0.08] dark:border-white/[0.08] lg:hidden"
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
          <div
            class="animate-spin rounded-full h-5 w-5 border-2 border-ink/10 border-t-pokemon-red"
          />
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
          <div
            class="animate-spin rounded-full h-5 w-5 border-2 border-ink/10 border-t-pokemon-red"
          />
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
            <p class="mt-1 text-sm text-ink-muted dark:text-zinc-400">
              Related printings and notable cards from {{ card.setName }}.
            </p>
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

        <div
          v-if="relatedLoading"
          class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
          aria-label="Loading recommended cards"
        >
          <div
            v-for="index in 5"
            :key="index"
            class="surface overflow-hidden rounded-xl border border-black/[0.06] dark:border-white/[0.08]"
          >
            <div
              class="aspect-[2.5/3.5] animate-pulse bg-black/[0.05] dark:bg-white/[0.05]"
            />
            <div class="space-y-2.5 p-3">
              <div
                class="h-3.5 w-2/3 animate-pulse rounded bg-black/[0.06] dark:bg-white/[0.06]"
              />
              <div
                class="h-2.5 w-full animate-pulse rounded bg-black/[0.05] dark:bg-white/[0.05]"
              />
              <div
                class="h-4 w-1/2 animate-pulse rounded bg-black/[0.06] dark:bg-white/[0.06]"
              />
            </div>
          </div>
        </div>

        <div
          v-else
          class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
        >
          <div
            v-for="relatedCard in relatedCards"
            :key="relatedCard.productId"
            class="relative"
            :aria-busy="relatedBusyIds.has(relatedCard.productId)"
          >
            <CollectionItemCard
              :card="relatedCard"
              :in-collection="isInCollection(relatedCard.productId)"
              :quantity="quantityOf(relatedCard.productId)"
              :class="
                relatedBusyIds.has(relatedCard.productId)
                  ? 'pointer-events-none opacity-55'
                  : ''
              "
              @toggle="handleRelatedToggle(relatedCard.productId)"
            />
            <div
              v-if="relatedBusyIds.has(relatedCard.productId)"
              class="pointer-events-none absolute bottom-2.5 right-2.5 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-pokemon-blue text-white shadow-sm"
              aria-hidden="true"
            >
              <div
                class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white"
              />
            </div>
          </div>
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

const rangeTrends = computed(() =>
  rangeDefinitions.map((option) => ({
    ...option,
    trend: fullTrend.value
      ? buildPriceTrend(fullTrend.value.points, option.days)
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

const formatHistoryDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-MY", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

const historyCoverageLabel = computed(() => {
  const history = fullTrend.value;
  if (!history) return "";
  return `${history.snapshotCount} recorded ${history.snapshotCount === 1 ? "snapshot" : "snapshots"} · ${formatHistoryDate(history.oldestAvailableDate)}–${formatHistoryDate(history.latestAvailableDate)}`;
});

const unavailableRangeLabel = computed(() => {
  const history = fullTrend.value;
  if (!history) return "";
  // Name every unavailable range, not just 1Y — if 6M is short too, saying so
  // is the same sentence. Snapshot counts and span-in-days were detail nobody
  // acts on; the window that *does* exist is the useful part.
  const unavailable = rangeOptions.value
    .filter((option) => option.disabled)
    .map((option) => option.label);
  if (!unavailable.length) return "";
  return `${unavailable.join(", ")} unavailable — ${formatHistoryDate(history.oldestAvailableDate)} – ${formatHistoryDate(history.latestAvailableDate)} record available`;
});

const selectedCoverageLabel = computed(() => {
  const selected = trend.value;
  if (!selected) return "";
  const label =
    rangeDefinitions.find((option) => option.days === selectedRange.value)
      ?.label ?? "Selected range";
  const firstDate = selected.points[0]?.date;
  const lastDate = selected.points[selected.points.length - 1]?.date;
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
  return `${label}: ${selected.points.length} recorded ${selected.points.length === 1 ? "snapshot" : "snapshots"} across ${spanDays} calendar ${spanDays === 1 ? "day" : "days"}.`;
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
  const latest = t?.latestAvailableDate ? new Date(t.latestAvailableDate) : null;
  const ageDays =
    latest && !Number.isNaN(latest.getTime())
      ? Math.max(0, (Date.now() - latest.getTime()) / 86_400_000)
      : null;
  return priceConfidence({
    market: card.value?.price?.market ?? secondary.value?.market ?? null,
    ageDays,
    snapshotCount: t?.snapshotCount ?? 0,
    min: t?.min ?? null,
    max: t?.max ?? null,
    // Asking prices from raw copies only. A slab is a different product and
    // would drag the comparison somewhere the raw market price never claimed
    // to be.
    listingPrices: activeRawListings.value.map((l) => l.price),
    sourceCount: secondary.value ? 2 : 1,
  });
});

const confidenceOpen = ref(false);
// One line under a low or missing price: the main reason, and what to do.
const lowConfidenceNote = computed(() => {
  const { level, reasons } = confidence.value;
  if (level !== "low" && level !== "none") return "";
  const lead = reasons[0] ?? "";
  return `${lead} Check recent sales before you price.`.trim();
});
// A different card is a different verdict; leaving it open would attach one
// card's reasons to another's price.
watch(card, () => (confidenceOpen.value = false));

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
    const nextCards = await withSecondaryPrices(await getRelatedCards(sourceCard, 5));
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
