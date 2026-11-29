<template>
  <div>
    <!-- Card first, large and centred, with back and options floating in
         the corners beside it rather than taking a row of their own. -->
    <div class="relative flex justify-center pt-1">
      <button
        type="button"
        class="absolute -left-2 top-0 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink transition-[background-color,transform] duration-150 ease-out hover:bg-black/[0.05] active:scale-[0.94] dark:text-white dark:hover:bg-white/[0.08]"
        aria-label="Back to TCGo Dex"
        @click="emit('back')"
      >
        <svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
      </button>
      <button
        type="button"
        class="absolute -right-2 top-0 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink transition-[background-color,transform] duration-150 ease-out hover:bg-black/[0.05] active:scale-[0.94] dark:text-white dark:hover:bg-white/[0.08]"
        aria-label="Card options"
        aria-haspopup="dialog"
        :aria-expanded="optionsOpen"
        @click="optionsOpen = true"
      >
        <!-- Sliders: "settings for this card", without a gear's
             app-preferences meaning. -->
        <svg class="h-[22px] w-[22px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
          <circle cx="15" cy="7" r="2" />
          <circle cx="9" cy="17" r="2" />
        </svg>
      </button>

      <div class="relative w-[58%] max-w-[15rem]">
        <div
          class="absolute inset-x-5 bottom-0 h-1/2 rounded-full bg-black/20 blur-2xl dark:bg-black/50"
          aria-hidden="true"
        />
        <div
          class="relative aspect-[2.5/3.5] overflow-hidden rounded-[0.9rem] bg-canvas-sunken shadow-card-hover ring-1 ring-black/[0.08] dark:bg-white/[0.04] dark:ring-white/[0.10]"
        >
          <CardImage :src="card.imageUrl" :alt="card.name" :width="240" />
        </div>
      </div>
    </div>

    <!-- Identity left, price right: the two things someone opens this page
         to read, side by side on the first screen. -->
    <div class="mt-6 flex items-start justify-between gap-3">
      <div class="min-w-0 flex-1">
        <h1
          class="font-display text-xl font-bold leading-tight tracking-tight text-ink [overflow-wrap:anywhere] dark:text-white"
        >
          {{ card.name }}
        </h1>
        <NuxtLink
          :to="`/collection?set=${encodeURIComponent(card.setName)}`"
          class="mt-1 line-clamp-2 self-start text-label font-medium leading-snug text-ink-muted transition-colors hover:text-pokemon-red dark:text-zinc-400"
          :aria-label="`See other cards from ${card.setName}`"
        >
          {{ card.setName }}
          <svg class="-mt-0.5 inline-block h-3.5 w-3.5 align-middle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
        </NuxtLink>
        <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span
            v-if="card.number"
            class="mr-0.5 text-xs text-ink-soft tabular-price dark:text-zinc-500"
            >{{ card.number }}</span
          >
          <span v-if="card.rarity" class="chip chip-gold">{{ card.rarity }}</span>
          <span class="chip">{{ card.language }}</span>
          <span v-if="card.price" class="chip">{{ card.price.subtype }}</span>
        </div>
      </div>

      <div class="shrink-0 text-right">
        <div class="flex items-center justify-end gap-1.5">
          <span
            class="inline-flex items-center rounded-md px-1.5 py-0.5 text-micro font-semibold"
            :class="CONFIDENCE_CLASS[confidence.level]"
          >
            {{ CONFIDENCE_LABEL[confidence.level] }}
          </span>
          <button
            type="button"
            class="relative inline-flex h-[18px] w-[18px] items-center justify-center rounded-full border border-black/[0.15] text-2xs font-bold text-ink-muted transition-colors before:absolute before:-inset-3 before:content-[''] hover:border-pokemon-red hover:text-pokemon-red dark:border-white/[0.20] dark:text-zinc-400"
            :aria-expanded="whyOpen"
            aria-controls="price-confidence-why-phone"
            :aria-label="`Why this is ${CONFIDENCE_LABEL[confidence.level].toLowerCase()}`"
            @click="whyOpen = !whyOpen"
          >
            ?
          </button>
        </div>
        <p
          v-if="headlinePrice !== null"
          class="mt-1 whitespace-nowrap text-[1.75rem] font-extrabold leading-none tracking-tight text-ink tabular-price dark:text-white"
        >
          <span class="mr-0.5 text-sm font-bold text-ink-muted dark:text-zinc-400">RM</span>{{ formatMyr(headlinePrice) }}
        </p>
        <p v-else class="mt-1.5 text-base font-bold text-ink-muted dark:text-zinc-300">
          Price unavailable
        </p>
        <p
          v-if="trend && trend.changePct !== null && trend.points.length >= 2"
          class="mt-1.5 inline-flex items-center gap-1 whitespace-nowrap text-xs font-bold tabular-price"
          :class="
            trend.changePct >= 0
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-rose-600 dark:text-rose-400'
          "
        >
          {{ trend.changePct >= 0 ? "▲" : "▼" }}
          {{ Math.abs(trend.changePct).toFixed(1) }}%
          <span class="font-semibold text-ink-soft dark:text-zinc-500">past {{ rangeLabel }}</span>
        </p>
      </div>
    </div>

    <!-- No TCGPlayer price: the figure above is the second source, and it
         says so. -->
    <p
      v-if="!card.price && secondary"
      class="mt-2 text-xs text-ink-soft dark:text-zinc-500"
    >
      Second source · {{ secondary.currency }} converted. No recent sales where
      we usually price this card.
    </p>
    <PriceConfidenceWhy
      id="price-confidence-why-phone"
      v-model:open="whyOpen"
      :confidence="confidence"
      :note="lowConfidenceNote"
    />

    <!-- The page's four actions as one strip: equal weight, thumb height,
         label under icon like a native action row. -->
    <div
      class="mt-5 grid divide-x divide-black/[0.06] rounded-2xl border border-black/[0.07] bg-white dark:divide-white/[0.07] dark:border-white/[0.08] dark:bg-white/[0.03]"
      :class="ebayAvailable ? 'grid-cols-4' : 'grid-cols-3'"
    >
      <button
        type="button"
        class="action"
        :disabled="!inCollection && collectionDisabled"
        :aria-haspopup="inCollection ? 'dialog' : undefined"
        @click="inCollection ? (optionsOpen = true) : emit('collect')"
      >
        <span
          class="action-icon"
          :class="inCollection ? 'text-emerald-600 dark:text-emerald-400' : 'text-pokemon-blue dark:text-sky-300'"
        >
          <div
            v-if="collectionBusy"
            class="h-5 w-5 animate-spin rounded-full border-2 border-current/25 border-t-current"
            aria-hidden="true"
          />
          <CollectedBadge v-else-if="inCollection" :quantity="ownedQuantity" size="sm" />
          <svg v-else class="h-[22px] w-[22px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </span>
        <span
          class="action-label"
          :class="inCollection ? 'text-emerald-700 dark:text-emerald-400' : 'text-pokemon-blue dark:text-sky-300'"
        >
          <template v-if="inCollection">
            In my Dex<span v-if="ownedQuantity > 1" class="tabular-price"> ×{{ ownedQuantity }}</span>
          </template>
          <template v-else>{{ signedIn ? collectionLabel.replace("Checking your Dex…", "Checking…") : "Add to Dex" }}</template>
        </span>
      </button>

      <button
        v-if="ebayAvailable"
        type="button"
        class="action"
        aria-haspopup="dialog"
        :disabled="ebayLoading"
        @click="emit('open-ebay')"
      >
        <span class="action-icon text-ink dark:text-white">
          <svg class="h-[22px] w-[22px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9-9-9Z" />
            <circle cx="8" cy="8" r="1.5" />
          </svg>
        </span>
        <span class="action-label text-ink dark:text-white">eBay</span>
      </button>

      <button type="button" class="action" @click="emit('jump-listings')">
        <span class="action-icon relative text-ink dark:text-white">
          <svg class="h-[22px] w-[22px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 8h16l-1.2 10.2A2 2 0 0 1 16.8 20H7.2a2 2 0 0 1-2-1.8L4 8Z" />
            <path d="M9 8V6a3 3 0 0 1 6 0v2" />
          </svg>
          <span
            v-if="listingCount > 0"
            class="absolute -right-2 -top-1 min-w-[18px] rounded-full bg-pokemon-red px-1 text-center text-2xs font-bold leading-[18px] text-white tabular-price"
            >{{ listingCount > 99 ? "99+" : listingCount }}</span
          >
        </span>
        <span class="action-label text-ink dark:text-white">On TCGo</span>
      </button>

      <button type="button" class="action" @click="share">
        <span class="action-icon text-ink dark:text-white">
          <svg v-if="!copied" class="h-[22px] w-[22px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 3v12M7 8l5-5 5 5" />
            <path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
          </svg>
          <svg v-else class="h-[22px] w-[22px] text-emerald-600 dark:text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>
        </span>
        <span class="action-label text-ink dark:text-white" aria-live="polite">{{ copied ? "Link copied" : "Share" }}</span>
      </button>
    </div>

    <BottomSheet v-model:open="optionsOpen" title="Card options">
      <ul class="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
        <li v-if="inCollection" class="flex min-h-14 items-center justify-between gap-4 py-2">
          <div>
            <p class="text-sm font-semibold text-ink dark:text-white">Copies in your Dex</p>
            <p class="text-xs text-ink-soft dark:text-zinc-500">Going to 0 removes the card.</p>
          </div>
          <div
            class="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-black/[0.10] bg-canvas-raised px-0.5 dark:border-white/[0.12] dark:bg-night-raised"
          >
            <button
              type="button"
              :disabled="collectionBusy"
              class="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:text-pokemon-red active:scale-[0.94] disabled:opacity-50 dark:text-zinc-300"
              :aria-label="ownedQuantity <= 1 ? 'Remove from Dex' : 'Remove one copy'"
              @click="emit('decrement')"
            >
              <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
            </button>
            <span class="min-w-[1.75rem] text-center text-base font-bold text-ink tabular-price dark:text-white" aria-live="polite">
              {{ ownedQuantity }}
            </span>
            <button
              type="button"
              :disabled="collectionBusy"
              class="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:text-pokemon-blue active:scale-[0.94] disabled:opacity-50 dark:text-zinc-300"
              aria-label="Add another copy"
              @click="emit('increment')"
            >
              <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            </button>
          </div>
        </li>
        <li v-else>
          <button
            type="button"
            class="sheet-row text-pokemon-blue dark:text-sky-300"
            :disabled="collectionDisabled"
            @click="emit('collect')"
          >
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            {{ collectionLabel }}
          </button>
        </li>
        <li>
          <button type="button" class="sheet-row" @click="copyLink">
            <svg class="h-5 w-5 text-ink-muted dark:text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
              <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
            </svg>
            {{ copied ? "Link copied" : "Copy link" }}
          </button>
        </li>
        <li>
          <NuxtLink
            :to="`/collection?set=${encodeURIComponent(card.setName)}`"
            class="sheet-row"
          >
            <svg class="h-5 w-5 text-ink-muted dark:text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="7" height="9" rx="1.5" />
              <rect x="14" y="3" width="7" height="9" rx="1.5" />
              <rect x="3" y="15" width="18" height="6" rx="1.5" />
            </svg>
            <span class="min-w-0 truncate">More from {{ card.setName }}</span>
          </NuxtLink>
        </li>
      </ul>
    </BottomSheet>
  </div>
</template>

<script setup lang="ts">
/**
 * Phone header of the Dex card page (kai's 2026-11-29 mockup): big centred
 * card, back and options in the corners, name and price side by side, then
 * one strip of actions (Dex, eBay, TCGo listings, Share). The page owns the
 * data and the Dex writes; this only lays them out and emits.
 */
import type { CatalogMatch, PriceTrend } from "~/composables/useCardCatalog";
import {
  CONFIDENCE_CLASS,
  CONFIDENCE_LABEL,
  type Confidence,
} from "~/shared/price-confidence";

const props = defineProps<{
  card: CatalogMatch;
  secondary: { market: number; currency: string } | null;
  trend: PriceTrend | null;
  rangeLabel: string;
  confidence: Confidence;
  lowConfidenceNote: string;
  inCollection: boolean;
  ownedQuantity: number;
  collectionBusy: boolean;
  collectionLabel: string;
  collectionDisabled: boolean;
  signedIn: boolean;
  listingCount: number;
  ebayAvailable: boolean;
  ebayLoading: boolean;
}>();

const emit = defineEmits<{
  back: [];
  collect: [];
  increment: [];
  decrement: [];
  "open-ebay": [];
  "jump-listings": [];
}>();

const optionsOpen = ref(false);
const whyOpen = ref(false);
// Another card is another verdict.
watch(
  () => props.card.productId,
  () => {
    whyOpen.value = false;
    optionsOpen.value = false;
  },
);
// Removing the last copy from the sheet leaves nothing to adjust there.
watch(
  () => props.inCollection,
  (now, before) => {
    if (before && !now) optionsOpen.value = false;
  },
);

// Price rule: TCGPlayer when it has one, the second source only when not.
const headlinePrice = computed(
  () => props.card.price?.market ?? props.secondary?.market ?? null,
);

const formatMyr = (value: number) =>
  value.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const copied = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;
const pageUrl = () => window.location.href.split("#")[0]!;

const copyLink = async () => {
  try {
    await navigator.clipboard.writeText(pageUrl());
    copied.value = true;
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => (copied.value = false), 2000);
  } catch {
    // Clipboard blocked (insecure context or denied): nothing to show.
  }
};

const share = async () => {
  if (navigator.share) {
    const price = headlinePrice.value;
    try {
      await navigator.share({
        title: props.card.name,
        text: price !== null
          ? `${props.card.name} · ${props.card.setName} · RM ${formatMyr(price)} on TCGo Dex`
          : `${props.card.name} · ${props.card.setName} on TCGo Dex`,
        url: pageUrl(),
      });
    } catch {
      // Dismissed share sheet.
    }
    return;
  }
  await copyLink();
};

onBeforeUnmount(() => clearTimeout(copiedTimer));
</script>

<style scoped>
.action {
  @apply flex min-h-[4.25rem] flex-col items-center justify-center gap-1 px-1 py-2.5 transition-[background-color,transform] duration-150 ease-out first:rounded-l-2xl last:rounded-r-2xl hover:bg-black/[0.03] active:scale-[0.97] active:bg-black/[0.04] disabled:opacity-60 dark:hover:bg-white/[0.04] dark:active:bg-white/[0.06];
}
.action-icon {
  @apply flex h-6 items-center justify-center;
}
.action-label {
  @apply max-w-full truncate text-xs font-semibold leading-tight;
}
.sheet-row {
  @apply flex min-h-14 w-full items-center gap-3 text-left text-sm font-semibold text-ink transition-opacity active:opacity-60 disabled:opacity-50 dark:text-white;
}
</style>
