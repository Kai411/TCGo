<template>
  <div
    class="relative isolate min-h-screen bg-canvas dark:bg-canvas-inverse text-ink dark:text-zinc-100 transition-colors"
  >
    <!-- A page can light the top of the screen with its own colours (the
         Dex card page: an Ambilight-style glow from the card's art). A tiny
         grid of the art's colours, drawn big and blurred behind the card and
         the see-through nav, then faded slowly into the page colour, never to
         a hard edge. Phones and desktop. -z-10 inside this isolated root:
         above the page colour, below everything else. -->
    <Transition name="page-tint">
      <div
        v-if="pageTint"
        class="page-glow pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px] overflow-hidden lg:h-[820px]"
        aria-hidden="true"
      >
        <img :src="pageTint.image" alt="" class="page-glow-img" />
      </div>
    </Transition>
    <AppNavbar />
    <EmailConfirmBar />
    <!-- pt-8 rather than py-8: the bottom padding already overrode the bottom half, so
         this is the same spacing said once. Under lg the top gap matches the
         px-4 side gutter, so content sits evenly inside the screen edges.

         A page whose first element is sticky wants to start flush against the
         nav — the gap makes the bar look detached and moves when you scroll.
         Those pages set `flushTop` in definePageMeta rather than each one
         cancelling the padding with a negative margin of its own.

         Bottom padding under lg clears the phone bottom nav: its 64px bar,
         its own max(16px, safe-area) bottom padding, the Sell circle that
         sticks ~22px above the bar, and an 18px gap. A flat pb-28 ignored
         the safe area, so on phones with a home indicator the circle sat on
         the last link of a page (Back to cart on checkout).

         On lg the footer below is pinned to the bottom of the screen (36px
         tall), so the bottom padding is the old 3rem plus that height, and the
         last row of a page scrolls clear of it. -->
    <main
      class="container mx-auto px-4 pb-[calc(6.5rem+max(16px,env(safe-area-inset-bottom)))] lg:pb-[5.25rem]"
      :class="route.meta.flushTop ? 'pt-0' : 'pt-4 lg:pt-8'"
    >
      <!-- Keyed on path so each page replays the enter animation. -->
      <div :key="route.path" class="page-in">
        <slot />
      </div>
    </main>
    <!-- Desktop only. On phones these links live on the Account tab
         (pages/account.vue), which the bottom nav reaches. Pinned to the
         bottom of the screen on lg so the links stay in sight; one 36px row
         with a translucent canvas behind it. Anything else fixed to the
         bottom on desktop (toasts, install prompt) sits above it. -->
    <footer
      class="hidden lg:flex fixed inset-x-0 bottom-0 z-30 h-9 select-none items-center bg-canvas/90 dark:bg-canvas-inverse/90 backdrop-blur border-t border-black/[0.05] dark:border-white/[0.06] text-micro text-ink-soft dark:text-zinc-500"
    >
      <div
        class="container mx-auto px-4 flex items-center justify-center gap-x-4 whitespace-nowrap"
      >
        <NuxtLink to="/landing" class="hover:text-pokemon-red transition-colors">About TCGo</NuxtLink>
        <NuxtLink
          v-for="link in LEGAL_LINKS"
          :key="link.to"
          :to="link.to"
          class="hover:text-pokemon-red transition-colors"
        >
          {{ link.label }}
        </NuxtLink>
        <span>© {{ new Date().getFullYear() }} TCGo Marketplace</span>
      </div>
    </footer>
    <BackToTop v-if="BACK_TO_TOP_PATHS.has(route.path)" />
    <InstallPrompt />
  </div>
</template>

<script setup lang="ts">
import { LEGAL_LINKS } from "~/shared/legal";

const route = useRoute();
// The long list pages that get a back-to-top button: Marketplace, Auctions
// and the Dex list. Chosen here so the pages themselves stay untouched.
const BACK_TO_TOP_PATHS = new Set(["/", "/auctions", "/collection"]);
const pageTint = usePageTint();
</script>

<style scoped>
/* The tint arrives once the card's colours are read: fade it in rather than
   pop, and out quickly on leave. Only opacity, so nothing moves. */
.page-tint-enter-active {
  transition: opacity 400ms ease-out;
}
.page-tint-leave-active {
  transition: opacity 150ms ease-out;
}
.page-tint-enter-from,
.page-tint-leave-to {
  opacity: 0;
}
/* Slow fade to the page colour: solid for the top 40%, gone by the bottom. */
.page-glow {
  -webkit-mask-image: linear-gradient(#000 0%, #000 40%, rgb(0 0 0 / 0.6) 60%, rgb(0 0 0 / 0.22) 80%, transparent 100%);
  mask-image: linear-gradient(#000 0%, #000 40%, rgb(0 0 0 / 0.6) 60%, rgb(0 0 0 / 0.22) 80%, transparent 100%);
}
/* Centred on where the card sits, larger than the screen so the blur has no
   edges to show, and blurred hard so the 8x11 grid melts into light. */
.page-glow-img {
  position: absolute;
  left: 50%;
  top: -14%;
  width: 160%;
  max-width: none;
  height: 82%;
  object-fit: cover;
  transform: translateX(-50%) scale(1.1);
  filter: blur(44px) saturate(1.15);
}
/* Desktop: the card sits on the left of a 72rem column, so the light comes
   from there, and the wide screen needs more blur to hide the grid. */
@media (min-width: 1024px) {
  .page-glow-img {
    left: max(0px, calc(50% - 36rem));
    width: min(100%, 72rem);
    height: 90%;
    top: -10%;
    transform: scale(1.25);
    filter: blur(80px) saturate(1.15);
  }
}
</style>
