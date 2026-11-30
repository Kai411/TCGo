<template>
  <!-- Loading state of the Dex card page: the same frame as DexCardHero
       (phone: one screen, card on top, name and price, actions, chart;
       desktop: card left, the rest in a column), with placeholder blocks
       where the data will land, so nothing jumps or flashes from an older
       layout when the card arrives. The back button is real: it works
       while the card loads. Keep the layout rules below in step with
       DexCardHero.vue. -->
  <div class="dex-hero" role="status" aria-busy="true">
    <span class="sr-only">Loading card</span>

    <div class="dex-hero__card relative flex justify-center pt-1 lg:pt-0">
      <button
        type="button"
        class="absolute -left-2 top-0 inline-flex lg:hidden h-11 w-11 items-center justify-center rounded-full text-ink transition-[background-color,transform] duration-150 ease-out hover:bg-black/[0.05] active:scale-[0.94] dark:text-white dark:hover:bg-white/[0.08]"
        aria-label="Back to TCGo Dex"
        @click="emit('back')"
      >
        <svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
      </button>

      <div
        class="skeleton relative h-full max-w-full aspect-[2.5/3.5] !rounded-[0.9rem] lg:!rounded-[1.1rem]"
        aria-hidden="true"
      />
    </div>

    <div class="dex-hero__body" aria-hidden="true">
      <!-- Name, set and chips left; confidence, price and change right. -->
      <div class="mt-3 flex items-start justify-between gap-3 lg:mt-0 lg:gap-6">
        <div class="min-w-0 flex-1">
          <div class="skeleton h-5 w-3/4 lg:h-9" />
          <div class="skeleton mt-1.5 h-3.5 w-1/2 lg:mt-2.5 lg:h-5" />
          <div class="mt-1.5 flex items-center gap-1.5 lg:mt-3">
            <div class="skeleton h-5 w-16 !rounded-full" />
            <div class="skeleton h-5 w-9 !rounded-full" />
          </div>
        </div>
        <div class="flex shrink-0 flex-col items-end">
          <div class="skeleton h-[18px] w-20" />
          <div class="skeleton mt-1.5 h-7 w-24 lg:mt-2.5 lg:h-12 lg:w-48" />
          <div class="skeleton mt-1.5 h-3.5 w-28 lg:mt-2.5 lg:h-4 lg:w-36" />
        </div>
      </div>

      <!-- Collect, Share (and options on desktop), same 44px height. -->
      <div class="mt-3 flex gap-2 lg:mt-6 lg:max-w-md">
        <div class="skeleton h-11 flex-1 !rounded-xl" />
        <div class="skeleton h-11 w-11 shrink-0 !rounded-xl" />
        <div class="skeleton h-11 w-11 shrink-0 !rounded-xl max-lg:hidden" />
      </div>

      <!-- Range switch and chart. -->
      <div class="mt-3 lg:mt-7 lg:border-t lg:border-black/[0.06] lg:pt-6 lg:dark:border-white/[0.08]">
        <div class="flex justify-end">
          <div class="skeleton h-9 w-56 !rounded-full" />
        </div>
        <div class="skeleton mt-3 w-full !rounded-xl" :style="{ height: `${chartHeight}px` }" />
        <!-- The chart's date and low/high line. -->
        <div class="mt-2.5 flex justify-between">
          <div class="skeleton h-3 w-12" />
          <div class="skeleton h-3 w-12" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  /** The chart's height once loaded, so the page doesn't shift. */
  chartHeight: number;
}>();

const emit = defineEmits<{ back: [] }>();
</script>

<style scoped>
/* Same frame as DexCardHero.vue; keep the two in step. */
@media (max-width: 1023.98px) {
  .dex-hero {
    display: flex;
    flex-direction: column;
    height: calc(100dvh - 10.5rem - max(16px, env(safe-area-inset-bottom)));
  }
  .dex-hero__card {
    flex: 1 1 0;
    min-height: 6.5rem;
    max-height: 22rem;
  }
}
@media (min-width: 1024px) {
  .dex-hero {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    column-gap: 3rem;
    align-items: start;
  }
  .dex-hero__card {
    height: clamp(22rem, calc(100dvh - 15rem), 30rem);
  }
}
</style>
