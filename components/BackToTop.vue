<template>
  <!-- Back to top (kai 2026-11-29) for the long list pages: Marketplace,
       Auctions and Dex. The layout decides where it shows (BACK_TO_TOP_PATHS
       in layouts/default.vue); every one of those pages scrolls the window,
       so this watches window.scrollY.

       Bottom right, clear of the phone bottom nav: its 64px bar plus its own
       max(16px, safe-area) padding, then a 16px gap. The Sell circle is in
       the middle of the bar, so it never reaches this corner. On lg it sits
       16px above the 36px pinned footer. z-30: under the bottom nav (z-40)
       and every sheet and dialog (z-50 and up). -->
  <Transition name="back-to-top">
    <button
      v-if="visible"
      type="button"
      aria-label="Back to top"
      title="Back to top"
      class="back-to-top surface fixed z-30 flex items-center justify-center rounded-full text-ink dark:text-zinc-100 shadow-card-hover dark:shadow-none dark:border-white/[0.1] lg:hover:text-pokemon-red focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pokemon-red/60"
      @click="toTop"
    >
      <svg
        class="h-5 w-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 19V5" />
        <path d="m5 12 7-7 7 7" />
      </svg>
    </button>
  </Transition>
</template>

<script setup lang="ts">
// Shows once you are about a screen and a half down: far enough that the
// way back is a real scroll, not so early that it covers the first rows.
const SHOW_AFTER_SCREENS = 1.5;

const visible = ref(false);
let frame = 0;

function update() {
  frame = 0;
  visible.value = window.scrollY > window.innerHeight * SHOW_AFTER_SCREENS;
}

function onScroll() {
  if (!frame) frame = requestAnimationFrame(update);
}

function toTop() {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
}

onMounted(() => {
  update();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
});

onBeforeUnmount(() => {
  window.removeEventListener("scroll", onScroll);
  window.removeEventListener("resize", onScroll);
  if (frame) cancelAnimationFrame(frame);
});
</script>

<style scoped>
.back-to-top {
  /* 44px in px, not rem: a tap target must not shrink with the page's type. */
  width: 44px;
  height: 44px;
  right: max(16px, env(safe-area-inset-right));
  bottom: calc(64px + max(16px, env(safe-area-inset-bottom)) + 16px);
  -webkit-tap-highlight-color: transparent;
  transition:
    color 150ms ease-out,
    transform 120ms ease-out;
}
@media (min-width: 1024px) {
  .back-to-top {
    right: max(24px, env(safe-area-inset-right));
    bottom: calc(36px + 16px);
  }
}
/* A press gives a small squeeze, so the tap is felt before the page moves. */
.back-to-top:active {
  transform: scale(0.94);
}

/* In: fade up from a touch smaller. Out: quicker, same path back. Only
   transform and opacity, so nothing reflows. The global reduced-motion
   rule cuts these to nothing. */
.back-to-top-enter-active {
  transition:
    opacity 200ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
}
.back-to-top-leave-active {
  transition:
    opacity 150ms ease-out,
    transform 150ms ease-out;
}
.back-to-top-enter-from,
.back-to-top-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.9);
}
</style>
