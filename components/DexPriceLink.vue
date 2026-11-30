<template>
  <!-- Quick link from a marketplace listing or auction to the card's TCGo
       Dex page. Only items picked from the Dex catalogue carry a productId;
       anything typed in by hand (or a card the Dex no longer has) renders
       nothing. Price rule as on the Dex page: TCGPlayer whenever it has a
       price, Cardmarket only when it has none, never averaged. -->
  <NuxtLink
    v-if="productId && state !== 'missing'"
    :to="`/collection/${productId}`"
    class="group flex items-center gap-3 rounded-xl px-3 py-2.5 surface hover:bg-black/[0.02] dark:hover:bg-white/[0.04] transition-[background-color,transform] duration-150 ease-out active:scale-[0.98]"
    :aria-label="ariaLabel"
  >
    <span class="w-9 h-9 shrink-0 rounded-lg flex items-center justify-center bg-pokemon-red/10 text-pokemon-red">
      <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="5.5" y="3.5" width="12" height="17" rx="2.5" />
        <path d="M8.4 15.4 10.8 12.6l2 1.6 2.4-3.4" />
        <path d="M20.4 1.7Q20.886 3.914 23.1 4.4Q20.886 4.886 20.4 7.1Q19.914 4.886 17.7 4.4Q19.914 3.914 20.4 1.7Z" fill="currentColor" stroke="none" />
      </svg>
    </span>
    <span class="min-w-0 flex-1 leading-tight" aria-hidden="true">
      <span class="block text-xs font-medium text-ink-muted dark:text-zinc-400">
        Dex market price<template v-if="secondary"> · Cardmarket</template>
      </span>
      <span
        v-if="state === 'loading'"
        class="mt-1 block h-4 w-20 rounded bg-black/[0.06] dark:bg-white/[0.08] animate-pulse"
      />
      <span v-else-if="market != null" class="mt-0.5 block tabular-price text-base font-bold text-ink dark:text-white">
        RM&nbsp;{{ formatMyr(market) }}
      </span>
      <span v-else class="mt-0.5 block text-sm font-semibold text-ink dark:text-white">
        See it in TCGo Dex
      </span>
    </span>
    <svg class="w-4 h-4 shrink-0 text-ink-faint dark:text-zinc-500 transition-transform duration-150 ease-out group-hover:translate-x-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  </NuxtLink>
</template>

<script setup lang="ts">
const props = defineProps<{ productId?: number | null }>();

type State = "loading" | "ready" | "missing";
const state = ref<State>("loading");
const market = ref<number | null>(null);
const secondary = ref(false);

const formatMyr = (value: number) =>
  value.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ariaLabel = computed(() =>
  market.value != null
    ? `Dex market price RM ${formatMyr(market.value)}${secondary.value ? " from Cardmarket" : ""}. Open in TCGo Dex`
    : "Open this card in TCGo Dex",
);

// Two existing Dex reads through the /api/dex proxy: the catalogue row with
// its TCGPlayer price, then the Cardmarket fallback only if that is empty.
const load = async (id: number | null | undefined) => {
  market.value = null;
  secondary.value = false;
  if (!id || !Number.isFinite(id)) {
    state.value = "missing";
    return;
  }
  state.value = "loading";
  try {
    const { getCardWithPrice, withSecondaryPrices } = useCardCatalog();
    const card = await getCardWithPrice(id);
    if (props.productId !== id) return; // a newer id took over
    if (!card) {
      state.value = "missing";
      return;
    }
    const [priced] = await withSecondaryPrices([card]);
    if (props.productId !== id) return;
    market.value = priced?.price?.market ?? null;
    secondary.value = Boolean(priced?.price?.secondary);
    state.value = "ready";
  } catch {
    // The link still works without a price.
    if (props.productId === id) state.value = "ready";
  }
};

onMounted(() => load(props.productId));
watch(() => props.productId, (id) => load(id));
</script>
