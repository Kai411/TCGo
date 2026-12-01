<template>
  <!-- Photo carousel shared by shop listings and auctions. Swipe on phones,
       arrows and thumbnails on desktop, tap to open the lightbox. -->
  <section aria-label="Photos" class="w-full max-w-[15rem] sm:max-w-[18rem] mx-auto md:max-w-none md:sticky md:top-24 lg:top-[8.75rem]">
    <div
      class="relative aspect-[3.55/5] rounded-2xl overflow-hidden"
      tabindex="0"
      role="region"
      aria-roledescription="carousel"
      :aria-label="`Photo ${active + 1} of ${images.length || 1}`"
      @keydown.left.prevent="prev"
      @keydown.right.prevent="next"
    >
      <div
        ref="scroller"
        class="absolute inset-0 flex overflow-x-auto overflow-y-hidden snap-x snap-mandatory rounded-2xl"
        style="scrollbar-width: none; -ms-overflow-style: none;"
        @scroll.passive="onScroll"
      >
        <div v-if="images.length === 0" class="w-full h-full shrink-0 snap-start">
          <CardImage src="" :alt="alt" />
        </div>
        <div
          v-for="(img, i) in images"
          :key="i"
          class="w-full h-full shrink-0 snap-start flex items-center justify-center"
        >
          <img
            :src="cdnUrl(img, 900)"
            :alt="`${alt}, photo ${i + 1}`"
            :loading="i === 0 ? 'eager' : 'lazy'"
            class="w-full h-full object-contain cursor-zoom-in"
            @click="openLightbox(images, i)"
          />
        </div>
      </div>

      <template v-if="images.length > 1">
        <button
          v-if="active > 0"
          type="button"
          @click="prev"
          aria-label="Previous photo"
          class="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-ink shadow-card hover:bg-white flex items-center justify-center transition-colors z-10"
        >
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
        </button>
        <button
          v-if="active < images.length - 1"
          type="button"
          @click="next"
          aria-label="Next photo"
          class="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-ink shadow-card hover:bg-white flex items-center justify-center transition-colors z-10"
        >
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6" /></svg>
        </button>
        <span
          class="absolute bottom-2 right-2 bg-black/70 text-white text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full z-10"
          aria-hidden="true"
        >
          {{ active + 1 }}/{{ images.length }}
        </span>
      </template>

      <!-- "Sold", "Reserved", "Ended" -->
      <div
        v-if="overlay"
        class="absolute inset-0 bg-black/40 flex items-center justify-center z-10 pointer-events-none"
      >
        <span class="px-3 py-1 rounded-full text-sm font-semibold bg-black/70 text-white">{{ overlay }}</span>
      </div>
    </div>

    <div v-if="images.length > 1" class="flex gap-2 mt-3 overflow-x-auto pb-1">
      <button
        v-for="(img, i) in images"
        :key="i"
        type="button"
        @click="scrollTo(i)"
        :aria-label="`Show photo ${i + 1}`"
        :aria-current="active === i ? 'true' : undefined"
        class="w-14 h-[4.75rem] shrink-0 rounded-lg overflow-hidden ring-2 transition"
        :class="active === i ? 'ring-pokemon-red' : 'ring-transparent opacity-70 hover:opacity-100'"
      >
        <img :src="cdnUrl(img, 160)" alt="" class="w-full h-full object-cover" />
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { cdnUrl } from "~/composables/useStorage";

const props = defineProps<{
  images: string[];
  alt: string;
  overlay?: string | null;
}>();

const { openLightbox } = useLightbox();
const active = ref(0);
const scroller = ref<HTMLElement | null>(null);

const scrollTo = (index: number) => {
  active.value = index;
  nextTick(() => {
    scroller.value?.scrollTo({ left: index * scroller.value.offsetWidth, behavior: "smooth" });
  });
};
const onScroll = () => {
  if (!scroller.value) return;
  active.value = Math.round(scroller.value.scrollLeft / scroller.value.offsetWidth);
};
const prev = () => scrollTo(Math.max(0, active.value - 1));
const next = () => scrollTo(Math.min(props.images.length - 1, active.value + 1));
</script>
