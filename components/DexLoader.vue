<!--
  DexLoader: the TCGo Dex icon (a card with a rising price line and the
  logo's sparkle, same drawing as the bottom nav's Dex tab) as a loading
  indicator for Dex pages.

  More going on than TcgoLoader, on purpose:
    - the card tilts side to side in 3D while a holo sheen slides across it;
    - the price line draws itself, a dot rides its tip, and when it reaches
      the top the dot sends out a ripple and the sparkle pops and spins;
    - then the line fades and the next "price check" starts.
  Only transform, opacity and stroke-dashoffset animate. Reduced motion shows
  the finished icon with a slow opacity pulse instead.

  Usage:
    <DexLoader />                    // 40px card with "TCGo Dex" under it
    <DexLoader size="sm" />          // under 32px: the card alone
    <DexLoader :logo="false" />      // card alone at any size
    <DexLoader size="lg" tile />     // white icon on the red Dex tile
    <DexLoader :size="120" label="Loading card" :delay="200" />
-->
<template>
  <span
    role="status"
    class="dex-loader"
    :class="{ 'dex-loader--tile': tile }"
    :style="{ '--dex-loader-delay': `${delay}ms` }"
  >
    <span
      class="dex-loader__stage"
      :style="{ width: `${px}px`, height: `${px}px` }"
      aria-hidden="true"
    >
    <span class="dex-loader__tilt">
      <svg viewBox="0 0 24 24" focusable="false">
        <defs>
          <clipPath :id="cardClipId">
            <rect x="5.5" y="3.5" width="12" height="17" rx="2.5" />
          </clipPath>
        </defs>

        <rect v-if="tile" class="dex-loader__tile" x="0" y="0" width="24" height="24" rx="6" />
        <g :transform="tile ? 'translate(3 3) scale(0.75)' : undefined">
          <!-- Card face, with a sheen sliding across it. -->
          <rect class="dex-loader__face" x="5.5" y="3.5" width="12" height="17" rx="2.5" />
          <g :clip-path="`url(#${cardClipId})`">
            <path class="dex-loader__sheen" d="M2 0h3.5l-7 26h-3.5z" />
          </g>
          <rect class="dex-loader__card" x="5.5" y="3.5" width="12" height="17" rx="2.5" />

          <!-- Price line, the dot on its tip, and the ripple at the top. -->
          <path class="dex-loader__line" d="M8.4 15.4 10.8 12.6l2 1.6 2.4-3.4" pathLength="1" />
          <circle class="dex-loader__ripple" cx="15.2" cy="10.8" r="1.2" />
          <circle class="dex-loader__dot" cx="0" cy="0" r="1.15" />

          <!-- The logo's sparkle off the top corner. -->
          <path
            class="dex-loader__sparkle"
            d="M20.4 1.7Q20.886 3.914 23.1 4.4Q20.886 4.886 20.4 7.1Q19.914 4.886 17.7 4.4Q19.914 3.914 20.4 1.7Z"
          />
        </g>
      </svg>
    </span>
    </span>

    <!-- "TCGo Dex" lockup under the card: the real wordmark plus a red
         "Dex" tab. Still, so the brand reads while the card moves. -->
    <span
      v-if="showLogo"
      class="dex-loader__logo"
      :style="{ height: `${logoPx}px`, marginTop: `${Math.round(px * 0.16)}px` }"
      aria-hidden="true"
    >
      <svg :viewBox="TCGO_WORDMARK_VIEWBOX" focusable="false">
        <path v-for="(d, i) in TCGO_LETTERS" :key="i" class="dex-loader__letters" :d="d" />
        <path :d="TCGO_RING" :fill="TCGO_RED" fill-rule="evenodd" />
      </svg>
      <span class="dex-loader__tab" :style="{ fontSize: `${Math.round(logoPx * 0.78)}px` }">Dex</span>
    </span>
    <span class="sr-only">{{ label }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed, useId } from "vue";
import {
  TCGO_LETTERS,
  TCGO_RED,
  TCGO_RING,
  TCGO_WORDMARK_VIEWBOX,
} from "~/shared/tcgo-logo-paths";

type Size = "xs" | "sm" | "md" | "lg" | "xl";

const props = withDefaults(
  defineProps<{
    /** Named size, or a width and height in px. */
    size?: Size | number;
    /** White icon on the red rounded Dex tile. */
    tile?: boolean;
    /** Show the "TCGo Dex" wordmark under the card (only at 32px and up). */
    logo?: boolean;
    /** Read out by screen readers. */
    label?: string;
    /** ms before the loader fades in, so quick loads don't flash it. */
    delay?: number;
  }>(),
  { size: "md", tile: false, logo: true, label: "Loading", delay: 0 },
);

const SIZES: Record<Size, number> = { xs: 16, sm: 24, md: 40, lg: 64, xl: 96 };

const px = computed(() =>
  typeof props.size === "number" ? props.size : SIZES[props.size] ?? SIZES.md,
);

// The wordmark is about a fifth of the card's height; under 32px it would
// be unreadable, so small loaders (buttons, inline) show the card only.
const showLogo = computed(() => props.logo && px.value >= 32);
const logoPx = computed(() => Math.max(10, Math.round(px.value * 0.22)));

// Per-instance id so several loaders on one page don't share a clip path.
const cardClipId = `dex-loader-card-${useId()}`;
</script>

<style scoped>
.dex-loader {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 0;
  vertical-align: middle;
  /* Card outline: ink on light, near-white on dark. Line and sparkle: Dex red. */
  color: #27272a;
  --dex-accent: #e3350d;
  animation: dex-loader-appear 200ms ease-out var(--dex-loader-delay) both;
}
:root.dark .dex-loader {
  color: #f4f4f5;
  --dex-accent: #ff4a24;
}
.dex-loader--tile,
:root.dark .dex-loader--tile {
  color: #fff;
  --dex-accent: #fff;
}

.dex-loader__stage {
  display: block;
  perspective: 240px;
}
.dex-loader__logo {
  display: inline-flex;
  align-items: center;
  gap: 0.18em;
}
.dex-loader__logo svg {
  height: 100%;
  width: auto;
}
.dex-loader__letters {
  /* Logo graphite on light, near-white on dark (as in the navbar logo). */
  fill: #45464a;
}
:root.dark .dex-loader__letters {
  fill: #f4f4f5;
}
.dex-loader__tab {
  display: inline-flex;
  align-items: center;
  height: 100%;
  padding: 0 0.32em;
  border-radius: 0.28em;
  background: #e3350d;
  color: #fff;
  font-weight: 900;
  font-style: italic;
  letter-spacing: -0.02em;
  line-height: 1;
}
.dex-loader__tilt {
  display: block;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
  animation: dex-loader-tilt 3.6s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}
.dex-loader__tilt svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.dex-loader__tile {
  fill: #e3350d;
}
.dex-loader__face {
  fill: currentColor;
  opacity: 0.07;
}
.dex-loader__sheen {
  fill: currentColor;
  opacity: 0.22;
  animation: dex-loader-sheen 3.6s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}
.dex-loader__card,
.dex-loader__line {
  fill: none;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.dex-loader__card {
  stroke: currentColor;
}
.dex-loader__line {
  stroke: var(--dex-accent);
  stroke-dasharray: 1 1;
  animation: dex-loader-draw 1.8s linear infinite;
}
.dex-loader__dot {
  fill: var(--dex-accent);
  animation: dex-loader-dot 1.8s linear infinite;
}
.dex-loader__ripple {
  fill: none;
  stroke: var(--dex-accent);
  stroke-width: 0.6;
  transform-box: fill-box;
  transform-origin: center;
  opacity: 0;
  animation: dex-loader-ripple 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}
.dex-loader__sparkle {
  fill: var(--dex-accent);
  transform-box: fill-box;
  transform-origin: center;
  animation: dex-loader-sparkle 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}

/* Tilt and sheen share one 3.6s swing, so the light seems fixed while the
   card turns under it. */
@keyframes dex-loader-tilt {
  0%,
  100% {
    transform: rotateY(-20deg) rotateX(6deg);
  }
  50% {
    transform: rotateY(20deg) rotateX(-4deg);
  }
}
@keyframes dex-loader-sheen {
  0%,
  100% {
    transform: translateX(19px);
  }
  50% {
    transform: translateX(1px);
  }
}

/* One "price check" every 1.8s. The line draws over the first 45% (linear,
   so the dot keeps pace), holds, fades, and resets. Dot keyframes sit at
   each corner, timed by segment length: 3.69, 2.56, 4.16 of 10.41. */
@keyframes dex-loader-draw {
  0% {
    stroke-dashoffset: 1;
    opacity: 1;
  }
  45%,
  72% {
    stroke-dashoffset: 0;
    opacity: 1;
  }
  88% {
    stroke-dashoffset: 0;
    opacity: 0;
  }
  100% {
    stroke-dashoffset: 1;
    opacity: 0;
  }
}
@keyframes dex-loader-dot {
  0% {
    transform: translate(8.4px, 15.4px) scale(1);
    opacity: 1;
  }
  16% {
    transform: translate(10.8px, 12.6px) scale(1);
  }
  27.1% {
    transform: translate(12.8px, 14.2px) scale(1);
  }
  45% {
    transform: translate(15.2px, 10.8px) scale(1);
  }
  50% {
    transform: translate(15.2px, 10.8px) scale(1.35);
  }
  56%,
  72% {
    transform: translate(15.2px, 10.8px) scale(1);
    opacity: 1;
  }
  88%,
  100% {
    transform: translate(15.2px, 10.8px) scale(0.4);
    opacity: 0;
  }
}
@keyframes dex-loader-ripple {
  0%,
  45% {
    transform: scale(1);
    opacity: 0;
  }
  46% {
    opacity: 0.8;
  }
  80%,
  100% {
    transform: scale(3.2);
    opacity: 0;
  }
}
@keyframes dex-loader-sparkle {
  0%,
  44% {
    transform: scale(0.55) rotate(0deg);
    opacity: 0.5;
  }
  56% {
    transform: scale(1.3) rotate(90deg);
    opacity: 1;
  }
  70% {
    transform: scale(1) rotate(90deg);
    opacity: 1;
  }
  100% {
    transform: scale(0.55) rotate(90deg);
    opacity: 0.5;
  }
}
@keyframes dex-loader-appear {
  from {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dex-loader__tilt,
  .dex-loader__sheen,
  .dex-loader__ripple,
  .dex-loader__sparkle {
    animation: none;
  }
  .dex-loader__stage {
  display: block;
  perspective: 240px;
}
.dex-loader__logo {
  display: inline-flex;
  align-items: center;
  gap: 0.18em;
}
.dex-loader__logo svg {
  height: 100%;
  width: auto;
}
.dex-loader__letters {
  /* Logo graphite on light, near-white on dark (as in the navbar logo). */
  fill: #45464a;
}
:root.dark .dex-loader__letters {
  fill: #f4f4f5;
}
.dex-loader__tab {
  display: inline-flex;
  align-items: center;
  height: 100%;
  padding: 0 0.32em;
  border-radius: 0.28em;
  background: #e3350d;
  color: #fff;
  font-weight: 900;
  font-style: italic;
  letter-spacing: -0.02em;
  line-height: 1;
}
.dex-loader__tilt {
    transform: none;
  }
  .dex-loader__line {
    animation: none;
    stroke-dashoffset: 0;
  }
  .dex-loader__dot {
    animation: none;
    transform: translate(15.2px, 10.8px);
  }
  .dex-loader svg {
    animation: dex-loader-pulse 1.4s ease-in-out infinite alternate;
  }
}
@keyframes dex-loader-pulse {
  to {
    opacity: 0.45;
  }
}
</style>
